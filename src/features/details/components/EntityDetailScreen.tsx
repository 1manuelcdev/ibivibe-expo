import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import type { BusinessDetail, CityDetail, EventDetail } from '@/features/details/detail-api';
import { useDetailViewModel } from '@/features/details/viewmodels/useDetailViewModel';
import { FavoriteButton } from '@/components/FavoriteButton';
import { BottomSheet } from '@/components/BottomSheet';
import { FullScreenImageViewer } from '@/components/FullScreenImageViewer';
import { useFavoritesViewModel } from '@/features/favorites/viewmodels/useFavoritesViewModel';
import { ReviewSection } from '@/features/reviews/components/ReviewSection';
import { colors } from '@/theme/tokens';

type Kind = 'city' | 'event' | 'business';
type BusinessPublicContact = {
  href: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  text: string;
};

export function EntityDetailScreen({
  id,
  kind,
  origin,
}: {
  id: string;
  kind: Kind;
  origin?: 'home';
}) {
  const router = useRouter();
  const query = useDetailViewModel(kind, id);
  const { accountId, add, favorites, remove } = useFavoritesViewModel();
  const data = query.data as CityDetail | EventDetail | BusinessDetail | undefined;

  function goBack() {
    if (kind === 'event' && origin === 'home') {
      router.replace('/(app)/home');
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else if (kind === 'event') {
      router.replace('/(app)/events');
    } else {
      router.back();
    }
  }

  if (query.isLoading)
    return (
      <DetailShell onBack={goBack}>
        <Loading />
      </DetailShell>
    );
  if (query.isError || !data)
    return (
      <DetailShell onBack={goBack}>
        <Empty
          icon="alert-circle-outline"
          text={`Erro ao carregar ${kind === 'city' ? 'cidade' : kind === 'event' ? 'evento' : 'empresa'}.`}
          onRetry={() => query.refetch()}
        />
      </DetailShell>
    );

  const title =
    kind === 'business'
      ? ((data as BusinessDetail).commercial_name ?? (data as BusinessDetail).name ?? 'Empresa')
      : (data as CityDetail | EventDetail).name;
  const image =
    kind === 'business'
      ? ((data as BusinessDetail).media?.[0]?.url ?? (data as BusinessDetail).avatar_url)
      : kind === 'city'
        ? (data as CityDetail).media?.find((media) => media.is_cover)?.url
        : (data as EventDetail).medias?.find((media) => media.is_cover)?.url;
  const tags = ((data as CityDetail | EventDetail | BusinessDetail).tags ?? []).map((tag) =>
    typeof tag === 'string' ? tag : tag.name,
  );
  const favorite = favorites.data?.find((item) =>
    kind === 'city'
      ? item.city_id === id
      : kind === 'event'
        ? item.event_id === id
        : item.business_id === id,
  );
  const isFavorite = Boolean(favorite);

  async function toggleFavorite() {
    if (!accountId || add.isPending || remove.isPending) return;
    if (favorite) {
      await remove.mutateAsync(favorite.id);
      return;
    }
    await add.mutateAsync({
      account_id: accountId,
      ...(kind === 'city'
        ? { city_id: id }
        : kind === 'event'
          ? { event_id: id }
          : { business_id: id }),
    });
  }

  if (kind === 'business') {
    return (
      <BusinessDetailPage
        data={data as BusinessDetail}
        disabled={!accountId || add.isPending || remove.isPending}
        isFavorite={isFavorite}
        onBack={() => router.back()}
        onToggleFavorite={toggleFavorite}
      />
    );
  }

  return (
    <DetailShell onBack={goBack}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Media
          image={image}
          icon={
            kind === 'city'
              ? 'location-outline'
              : kind === 'event'
                ? 'calendar-outline'
                : 'briefcase-outline'
          }
        />
        <View style={styles.titleRow}>
          <Text style={styles.title}>{title}</Text>
          <FavoriteButton
            disabled={!accountId || add.isPending || remove.isPending}
            isFavorite={isFavorite}
            onPress={toggleFavorite}
            size={26}
          />
        </View>
        <View style={styles.tags}>
          {(tags.length
            ? tags
            : [kind === 'city' ? 'Cidade' : kind === 'event' ? 'Evento' : 'Negócio']
          ).map((tag) => (
            <Text key={tag} style={styles.tag}>
              {tag}
            </Text>
          ))}
        </View>
        {kind === 'event' ? (
          <EventBody data={data as EventDetail} />
        ) : (
          <CityBody data={data as CityDetail} />
        )}
      </ScrollView>
    </DetailShell>
  );
}

function DetailShell({ children, onBack }: { children: React.ReactNode; onBack: () => void }) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={onBack}>
          <Ionicons color={colors.foreground} name="arrow-back" size={24} />
        </Pressable>
        <View style={styles.headerSpacer} />
      </View>
      {children}
    </View>
  );
}
function Media({ image, icon }: { image?: string | null; icon: keyof typeof Ionicons.glyphMap }) {
  const [failed, setFailed] = useState(false);
  return image && !failed ? (
    <Image
      onError={() => setFailed(true)}
      resizeMode="cover"
      source={{ uri: image }}
      style={styles.media}
    />
  ) : (
    <View style={[styles.media, styles.mediaFallback]}>
      <Ionicons color={colors.mutedForeground} name={icon} size={56} />
    </View>
  );
}
function Description({ text }: { text?: string | null }) {
  return <Text style={styles.description}>{text?.trim() || 'Sem descrição disponível.'}</Text>;
}
function EventBody({ data }: { data: EventDetail }) {
  return (
    <View style={styles.body}>
      <Info icon="calendar-outline" text={formatDate(data.start_date, data.end_date)} />
      <Description text={data.description} />
      <ReviewSection entityId={data.id} kind="event" />
      <SectionTitle text="Mais informações" />
    </View>
  );
}
function CityBody({ data }: { data: CityDetail }) {
  return (
    <View style={styles.body}>
      <Description text={data.description} />
      <SectionTitle text="Acontecendo agora" />
    </View>
  );
}
function BusinessDetailPage({
  data,
  disabled,
  isFavorite,
  onBack,
  onToggleFavorite,
}: {
  data: BusinessDetail;
  disabled: boolean;
  isFavorite: boolean;
  onBack: () => void;
  onToggleFavorite: () => Promise<void>;
}) {
  const [activeSheet, setActiveSheet] = useState<'contact' | 'hours' | 'location' | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const title = data.commercial_name ?? data.name ?? 'Empresa';
  const slug = title.toLocaleLowerCase('pt-BR').replaceAll(/\s+/g, '-');
  // A descrição é um atributo da empresa. `bio` é da conta proprietária e só
  // serve como compatibilidade para empresas criadas antes desse alinhamento.
  const description = data.description?.trim() || data.bio?.trim() || 'Sem descrição disponível.';
  const contactRows = [
    data.contact?.phone && {
      href: `tel:${data.contact.phone.replace(/[^\d+]/g, '')}`,
      icon: 'call-outline' as const,
      label: 'Telefone',
      text: data.contact.phone,
    },
    data.contact?.whatsapp && {
      href: toWhatsAppUrl(data.contact.whatsapp),
      icon: 'logo-whatsapp' as const,
      label: 'WhatsApp',
      text: data.contact.whatsapp,
    },
    data.contact?.public_email && {
      href: `mailto:${data.contact.public_email}`,
      icon: 'mail-outline' as const,
      label: 'E-mail',
      text: data.contact.public_email,
    },
    data.contact?.website && {
      href: toWebUrl(data.contact.website),
      icon: 'globe-outline' as const,
      label: 'Site',
      text: data.contact.website,
    },
    data.contact?.instagram && {
      href: toInstagramUrl(data.contact.instagram),
      icon: 'logo-instagram' as const,
      label: 'Instagram',
      text: data.contact.instagram,
    },
    data.contact?.facebook && {
      href: toFacebookUrl(data.contact.facebook),
      icon: 'logo-facebook' as const,
      label: 'Facebook',
      text: data.contact.facebook,
    },
  ].filter(Boolean) as Array<{
    href: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    text: string;
  }>;
  const locations = data.locations ?? [];
  const hours = data.hours ?? [];
  const mainLocation = locations.find((location) => location.is_headquarter) ?? locations[0];
  const mainSchedule = getTodaySchedule(hours, mainLocation?.id);
  const contactSummary = contactRows.length
    ? `${contactRows.length} canais para falar com a empresa`
    : 'Contatos não informados';
  const hoursSummary = mainSchedule
    ? mainSchedule.is_closed
      ? 'Fechado hoje'
      : `Hoje · ${mainSchedule.opens_at ?? '—'}–${mainSchedule.closes_at ?? '—'}`
    : hours.length
      ? 'Ver horários cadastrados'
      : 'Horários não informados';
  const locationSummary = mainLocation
    ? [
        mainLocation.city?.name,
        mainLocation.address ?? mainLocation.address_specific,
        locations.length > 1 ? `+${locations.length - 1} unidades` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Localização não informada';
  const hoursByLocation = groupBusinessHours(hours, locations);
  const galleryImages =
    data.media?.filter((item) => item.media_type !== 'video').map((item) => item.url) ?? [];
  if (!galleryImages.length && data.avatar_url) galleryImages.push(data.avatar_url);

  return (
    <View style={styles.screen}>
      <View style={styles.businessHeader}>
        <Pressable accessibilityLabel="Voltar" hitSlop={12} onPress={onBack}>
          <Ionicons color={colors.foreground} name="arrow-back" size={25} />
        </Pressable>
        <Text numberOfLines={1} style={styles.businessSlug}>
          {slug}
        </Text>
        <FavoriteButton
          disabled={disabled}
          isFavorite={isFavorite}
          onPress={onToggleFavorite}
          size={26}
        />
      </View>
      <ScrollView
        contentContainerStyle={styles.businessContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.businessProfile}>
          {data.avatar_url ? (
            <Image source={{ uri: data.avatar_url }} style={styles.businessAvatar} />
          ) : (
            <View style={styles.businessAvatar} />
          )}
          <View style={styles.businessProfileText}>
            <View style={styles.businessNameRow}>
              <Text numberOfLines={1} style={styles.businessName}>
                {title}
              </Text>
              {data.is_verified ? (
                <Ionicons color="#4ADE80" name="diamond-outline" size={16} />
              ) : null}
            </View>
            <View style={styles.businessTags}>
              {(data.tags?.length ? data.tags : ['Negócio']).slice(0, 3).map((tag) => (
                <Text key={tag} style={styles.businessTag}>
                  {tag}
                </Text>
              ))}
            </View>
          </View>
        </View>

        <Text style={styles.businessDescription}>{description}</Text>
        <BusinessMediaCarousel images={galleryImages} onOpenImage={setViewerIndex} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.actionScroller}>
          <View style={styles.businessActions}>
            <BusinessAction
              detail={contactSummary}
              icon="albums-outline"
              label="Contatos e Redes sociais"
              onPress={() => setActiveSheet('contact')}
            />
            <BusinessAction
              detail={hoursSummary}
              icon="time-outline"
              label="Horário de funcionamento"
              onPress={() => setActiveSheet('hours')}
            />
            <BusinessAction
              detail={locationSummary}
              icon="location-outline"
              label="Localização"
              onPress={() => setActiveSheet('location')}
            />
          </View>
        </ScrollView>

        <ReviewSection entityId={data.id} kind="business" />

        {data.services?.length ? (
          <View style={styles.businessServiceSection}>
            <SectionTitle text="Serviços" />
            {data.services.map((service) => (
              <View key={service.name} style={styles.businessServiceRow}>
                <Ionicons color={colors.primary} name="checkmark-circle-outline" size={20} />
                <Text style={styles.businessServiceName}>{service.name}</Text>
                {service.price != null ? (
                  <Text style={styles.businessServicePrice}>
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                      service.price,
                    )}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <BusinessInfoSheet
        onClose={() => setActiveSheet(null)}
        title="Contatos e redes sociais"
        visible={activeSheet === 'contact'}
      >
        {contactRows.length ? (
          contactRows.map((item) => (
            <BusinessContactRow
              key={item.label}
              item={item}
              onPress={() => void openBusinessContact(item)}
            />
          ))
        ) : (
          <SheetEmpty text="Esta empresa ainda não informou contatos públicos." />
        )}
      </BusinessInfoSheet>
      <BusinessInfoSheet
        onClose={() => setActiveSheet(null)}
        title="Horário de funcionamento"
        visible={activeSheet === 'hours'}
      >
        {hoursByLocation.length ? (
          hoursByLocation.map((group) => (
            <View key={group.key} style={styles.hoursGroup}>
              <Text style={styles.hoursGroupTitle}>{group.label}</Text>
              {group.hours.map((hour) => (
                <View key={`${group.key}-${hour.weekday}`} style={styles.hoursRow}>
                  <Text style={styles.hoursDay}>{weekdayName(hour.weekday)}</Text>
                  <View style={styles.hoursValueGroup}>
                    <Text
                      style={[
                        styles.hoursValue,
                        hour.is_closed ? styles.closedValue : styles.openValue,
                      ]}
                    >
                      {hour.is_closed
                        ? 'Fechado'
                        : `${hour.opens_at ?? '—'} às ${hour.closes_at ?? '—'}`}
                    </Text>
                    {hour.break_start && hour.break_end ? (
                      <Text style={styles.hoursBreak}>
                        Pausa {hour.break_start}–{hour.break_end}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ))
        ) : (
          <SheetEmpty text="Esta empresa ainda não informou seus horários." />
        )}
      </BusinessInfoSheet>
      <BusinessInfoSheet
        onClose={() => setActiveSheet(null)}
        title="Localização"
        visible={activeSheet === 'location'}
      >
        {locations.length ? (
          locations.map((location, index) => (
            <View
              key={location.id ?? location.city_id ?? `${location.city?.name}-${index}`}
              style={styles.locationCard}
            >
              <View style={styles.locationIconBubble}>
                <Ionicons color={colors.primary} name="location-outline" size={20} />
              </View>
              <View style={styles.locationText}>
                <Text style={styles.locationName}>
                  {location.city?.name ?? 'Localização'}
                  {location.is_headquarter ? ' · Matriz' : ''}
                </Text>
                {(location.address ?? location.address_specific) ? (
                  <Text style={styles.locationAddress}>
                    {location.address ?? location.address_specific}
                  </Text>
                ) : null}
                {location.neighborhood ? (
                  <Text style={styles.locationMeta}>{location.neighborhood}</Text>
                ) : null}
                {location.postal_code ? (
                  <Text style={styles.locationMeta}>CEP {location.postal_code}</Text>
                ) : null}
                {getMapUrl(location) ? (
                  <Pressable
                    onPress={() => void openBusinessLocation(location)}
                    style={styles.mapButton}
                  >
                    <Text style={styles.mapButtonText}>Abrir no mapa</Text>
                    <Ionicons color={colors.primary} name="open-outline" size={15} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <SheetEmpty text="Esta empresa ainda não informou uma localização." />
        )}
      </BusinessInfoSheet>
      <FullScreenImageViewer
        images={galleryImages}
        initialIndex={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
        visible={viewerIndex !== null}
      />
    </View>
  );
}

function BusinessAction({
  detail,
  icon,
  label,
  onPress,
}: {
  detail: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.businessAction}>
      <View style={styles.businessActionTop}>
        <View style={styles.businessActionIcon}>
          <Ionicons color={colors.primary} name={icon} size={20} />
        </View>
        <Ionicons color={colors.mutedForeground} name="chevron-forward" size={16} />
      </View>
      <Text style={styles.businessActionText}>{label}</Text>
      <Text numberOfLines={2} style={styles.businessActionDetail}>
        {detail}
      </Text>
    </Pressable>
  );
}

function BusinessContactRow({
  item,
  onPress,
}: {
  item: BusinessPublicContact;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={styles.contactRow}>
      <View style={styles.contactIconBubble}>
        <Ionicons color={colors.primary} name={item.icon} size={20} />
      </View>
      <View style={styles.contactTextGroup}>
        <Text style={styles.contactLabel}>{item.label}</Text>
        <Text numberOfLines={2} style={styles.contactValue}>
          {item.text}
        </Text>
      </View>
      <Ionicons color={colors.mutedForeground} name="open-outline" size={17} />
    </Pressable>
  );
}

async function openBusinessContact(contact: BusinessPublicContact) {
  try {
    await Linking.openURL(contact.href);
  } catch {
    Alert.alert(
      'Link indisponível',
      `Não foi possível abrir ${contact.label.toLocaleLowerCase('pt-BR')}.`,
    );
  }
}

function toWebUrl(value: string) {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

function toWhatsAppUrl(value: string) {
  if (/^https?:\/\//i.test(value)) return value;
  const number = value.replace(/\D/g, '');
  return number ? `https://wa.me/${number}` : toWebUrl(value);
}

function toInstagramUrl(value: string) {
  if (/^https?:\/\//i.test(value) || /instagram\.com/i.test(value)) return toWebUrl(value);
  return `https://instagram.com/${value.trim().replace(/^@/, '')}`;
}

function toFacebookUrl(value: string) {
  if (/^https?:\/\//i.test(value) || /facebook\.com|fb\.me/i.test(value)) return toWebUrl(value);
  return `https://facebook.com/${value.trim().replace(/^@/, '')}`;
}

function getMapUrl(location: NonNullable<BusinessDetail['locations']>[number]) {
  if (location.map_url) return location.map_url;
  if (location.latitude != null && location.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;
  }
  return null;
}

async function openBusinessLocation(location: NonNullable<BusinessDetail['locations']>[number]) {
  const url = getMapUrl(location);
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Mapa indisponível', 'Não foi possível abrir esta localização no mapa.');
  }
}

function getTodaySchedule(hours: NonNullable<BusinessDetail['hours']>, locationId?: string) {
  const weekday = new Date().getDay();
  return (
    hours.find((hour) => hour.weekday === weekday && hour.business_city_id === locationId) ??
    hours.find((hour) => hour.weekday === weekday && !hour.business_city_id)
  );
}

function groupBusinessHours(
  hours: NonNullable<BusinessDetail['hours']>,
  locations: NonNullable<BusinessDetail['locations']>,
) {
  const groups = new Map<
    string,
    { key: string; label: string; hours: NonNullable<BusinessDetail['hours']> }
  >();
  for (const hour of hours) {
    const key = hour.business_city_id ?? 'general';
    const location = locations.find((item) => item.id === hour.business_city_id);
    const label = location
      ? `${location.city?.name ?? 'Unidade'}${location.is_headquarter ? ' · Matriz' : ''}`
      : 'Horário geral';
    const group = groups.get(key) ?? { key, label, hours: [] };
    group.hours.push(hour);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    hours: [...group.hours].sort((left, right) => left.weekday - right.weekday),
  }));
}

function BusinessInfoSheet({
  children,
  onClose,
  title,
  visible,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
  visible: boolean;
}) {
  return (
    <BottomSheet onClose={onClose} visible={visible}>
      <View style={styles.sheetHeader}>
        <Text style={styles.sheetTitle}>{title}</Text>
        <Pressable accessibilityLabel="Fechar" onPress={onClose}>
          <Ionicons color={colors.foreground} name="close" size={24} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </BottomSheet>
  );
}

function SheetEmpty({ text }: { text: string }) {
  return <Text style={styles.sheetEmpty}>{text}</Text>;
}

function BusinessMediaCarousel({
  images,
  onOpenImage,
}: {
  images: string[];
  onOpenImage: (index: number) => void;
}) {
  const { width } = useWindowDimensions();
  const mediaWidth = width - 32;
  const [activeIndex, setActiveIndex] = useState(0);

  if (!images.length) {
    return (
      <View style={[styles.businessMedia, styles.businessMediaFallback]}>
        <Ionicons color={colors.mutedForeground} name="image-outline" size={44} />
      </View>
    );
  }

  return (
    <View style={styles.businessCarousel}>
      <ScrollView
        horizontal
        onMomentumScrollEnd={(event) =>
          setActiveIndex(Math.round(event.nativeEvent.contentOffset.x / mediaWidth))
        }
        pagingEnabled
        showsHorizontalScrollIndicator={false}
      >
        {images.map((uri, index) => (
          <Pressable key={`${uri}-${index}`} onPress={() => onOpenImage(index)}>
            <Image source={{ uri }} style={[styles.businessMedia, { width: mediaWidth }]} />
          </Pressable>
        ))}
      </ScrollView>
      {images.length > 1 ? (
        <View style={styles.carouselDots}>
          {images.map((uri, index) => (
            <View
              key={`${uri}-dot`}
              style={index === activeIndex ? styles.carouselDotActive : styles.carouselDot}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
function Info({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text?: string | null }) {
  if (!text) return null;
  return (
    <View style={styles.info}>
      <Ionicons color={colors.mutedForeground} name={icon} size={20} />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  );
}
function SectionTitle({ text }: { text: string }) {
  return <Text style={styles.sectionTitle}>{text}</Text>;
}
function Loading() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}
function Empty({
  icon,
  onRetry,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onRetry: () => void;
  text: string;
}) {
  return (
    <View style={styles.loading}>
      <Ionicons color={colors.mutedForeground} name={icon} size={56} />
      <Text style={styles.description}>{text}</Text>
      <Pressable onPress={onRetry} style={styles.retry}>
        <Text style={styles.retryText}>Tentar novamente</Text>
      </Pressable>
    </View>
  );
}
function formatDate(start?: string, end?: string) {
  if (!start) return 'Data não informada';
  const format = (value: string) =>
    new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
      new Date(value),
    );
  return end ? `${format(start)} – ${format(end)}` : format(start);
}
function weekdayName(weekday: number) {
  return (
    [
      'Domingo',
      'Segunda-feira',
      'Terça-feira',
      'Quarta-feira',
      'Quinta-feira',
      'Sexta-feira',
      'Sábado',
    ][weekday] ?? 'Dia não informado'
  );
}

const styles = {
  screen: { backgroundColor: colors.background, flex: 1 },
  header: {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    height: 56,
    paddingHorizontal: 16,
  },
  headerSpacer: { flex: 1 },
  content: { gap: 16, paddingBottom: 32, paddingHorizontal: 16 },
  businessHeader: {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    height: 56,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 16,
  },
  businessSlug: {
    color: colors.foreground,
    flex: 1,
    fontFamily: 'DMSans-Medium',
    fontSize: 18,
    marginHorizontal: 20,
    textAlign: 'center' as const,
  },
  businessContent: { gap: 16, paddingBottom: 40, paddingHorizontal: 16, paddingTop: 24 },
  businessProfile: { alignItems: 'flex-start' as const, flexDirection: 'row' as const, gap: 10 },
  businessAvatar: { backgroundColor: '#4D4D56', borderRadius: 32, height: 64, width: 64 },
  businessProfileText: { flex: 1, gap: 6, paddingTop: 1 },
  businessNameRow: { alignItems: 'center' as const, flexDirection: 'row' as const, gap: 3 },
  businessName: {
    color: colors.foreground,
    fontFamily: 'DMSans-Medium',
    fontSize: 16,
    maxWidth: '92%',
  },
  businessTags: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 4 },
  businessTag: {
    backgroundColor: '#27272A',
    borderRadius: 32,
    color: colors.foreground,
    fontFamily: 'DMSans-Medium',
    fontSize: 12,
    overflow: 'hidden' as const,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  businessDescription: {
    color: colors.foreground,
    fontFamily: 'DMSans-Regular',
    fontSize: 14,
    lineHeight: 18,
  },
  businessCarousel: { borderRadius: 12, height: 256, overflow: 'hidden' as const },
  businessMedia: { backgroundColor: '#27272A', borderRadius: 12, height: 256 },
  businessMediaFallback: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    width: '100%' as const,
  },
  carouselDots: {
    alignItems: 'center' as const,
    bottom: 16,
    flexDirection: 'row' as const,
    gap: 6,
    justifyContent: 'center' as const,
    left: 0,
    position: 'absolute' as const,
    right: 0,
  },
  carouselDot: { backgroundColor: '#71717A', borderRadius: 8, height: 8, width: 10 },
  carouselDotActive: { backgroundColor: colors.foreground, borderRadius: 8, height: 8, width: 30 },
  actionScroller: { marginHorizontal: -16 },
  businessActions: { flexDirection: 'row' as const, gap: 12, paddingHorizontal: 16 },
  businessAction: {
    backgroundColor: '#27272A',
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 7,
    height: 128,
    justifyContent: 'flex-start' as const,
    padding: 12,
    width: 176,
  },
  businessActionTop: {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
  },
  businessActionIcon: {
    alignItems: 'center' as const,
    backgroundColor: 'rgba(159,255,139,0.1)',
    borderRadius: 18,
    height: 34,
    justifyContent: 'center' as const,
    width: 34,
  },
  businessActionText: {
    color: colors.foreground,
    fontFamily: 'DMSans-SemiBold',
    fontSize: 14,
    lineHeight: 18,
  },
  businessActionDetail: {
    color: colors.mutedForeground,
    fontFamily: 'DMSans-Regular',
    fontSize: 12,
    lineHeight: 16,
  },
  sheetHeader: {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
  },
  sheetTitle: { color: colors.foreground, fontFamily: 'DMSans-Medium', fontSize: 18 },
  sheetContent: { gap: 16, paddingBottom: 16, paddingTop: 20 },
  sheetEmpty: {
    color: colors.mutedForeground,
    fontFamily: 'DMSans-Regular',
    fontSize: 14,
    lineHeight: 20,
  },
  hoursGroup: { gap: 2 },
  hoursGroupTitle: {
    color: colors.foreground,
    fontFamily: 'DMSans-SemiBold',
    fontSize: 15,
    marginBottom: 4,
    marginTop: 8,
  },
  hoursRow: {
    alignItems: 'flex-start' as const,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    minHeight: 42,
    paddingVertical: 10,
  },
  hoursDay: { color: colors.foreground, fontFamily: 'DMSans-Medium', fontSize: 14 },
  hoursValueGroup: { alignItems: 'flex-end' as const, gap: 2 },
  hoursValue: { fontFamily: 'DMSans-Medium', fontSize: 14 },
  openValue: { color: colors.primary },
  closedValue: { color: colors.mutedForeground },
  hoursBreak: { color: colors.mutedForeground, fontFamily: 'DMSans-Regular', fontSize: 11 },
  locationCard: {
    backgroundColor: '#27272A',
    borderRadius: 14,
    flexDirection: 'row' as const,
    gap: 12,
    padding: 14,
  },
  locationIconBubble: {
    alignItems: 'center' as const,
    backgroundColor: 'rgba(159,255,139,0.1)',
    borderRadius: 20,
    height: 38,
    justifyContent: 'center' as const,
    width: 38,
  },
  locationText: { flex: 1, gap: 4 },
  locationName: { color: colors.foreground, fontFamily: 'DMSans-Medium', fontSize: 14 },
  locationAddress: {
    color: colors.mutedForeground,
    fontFamily: 'DMSans-Regular',
    fontSize: 14,
    lineHeight: 20,
  },
  locationMeta: { color: colors.mutedForeground, fontFamily: 'DMSans-Regular', fontSize: 12 },
  mapButton: {
    alignItems: 'center' as const,
    alignSelf: 'flex-start' as const,
    flexDirection: 'row' as const,
    gap: 5,
    marginTop: 4,
    paddingVertical: 4,
  },
  mapButtonText: { color: colors.primary, fontFamily: 'DMSans-SemiBold', fontSize: 13 },
  contactRow: {
    alignItems: 'center' as const,
    backgroundColor: '#27272A',
    borderRadius: 14,
    flexDirection: 'row' as const,
    gap: 12,
    minHeight: 64,
    padding: 12,
  },
  contactIconBubble: {
    alignItems: 'center' as const,
    backgroundColor: 'rgba(159,255,139,0.1)',
    borderRadius: 20,
    height: 38,
    justifyContent: 'center' as const,
    width: 38,
  },
  contactTextGroup: { flex: 1, gap: 2 },
  contactLabel: { color: colors.mutedForeground, fontFamily: 'DMSans-Medium', fontSize: 12 },
  contactValue: {
    color: colors.foreground,
    fontFamily: 'DMSans-Medium',
    fontSize: 14,
    lineHeight: 19,
  },
  businessServiceSection: { backgroundColor: '#27272A', borderRadius: 14, gap: 12, padding: 14 },
  businessServiceRow: { alignItems: 'center' as const, flexDirection: 'row' as const, gap: 9 },
  businessServiceName: {
    color: colors.foreground,
    flex: 1,
    fontFamily: 'DMSans-Medium',
    fontSize: 14,
  },
  businessServicePrice: { color: colors.primary, fontFamily: 'DMSans-SemiBold', fontSize: 13 },
  reviewSection: { gap: 10, marginTop: 6 },
  reviewTitle: { color: colors.foreground, fontFamily: 'DMSans-SemiBold', fontSize: 18 },
  reviewSummary: {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
  },
  ratingRow: { alignItems: 'center' as const, flexDirection: 'row' as const, gap: 10 },
  ratingValue: { color: colors.foreground, fontFamily: 'DMSans-Medium', fontSize: 24 },
  stars: { flexDirection: 'row' as const, gap: 2 },
  reviewButton: {
    borderColor: '#4D4D56',
    borderRadius: 24,
    borderWidth: 1.6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  reviewButtonText: { color: '#F4F4F5', fontFamily: 'DMSans-Medium', fontSize: 14 },
  reviewCount: { color: colors.mutedForeground, fontFamily: 'DMSans-Regular', fontSize: 12 },
  businessInfoSection: {
    backgroundColor: '#27272A',
    borderRadius: 12,
    gap: 14,
    marginTop: 6,
    padding: 14,
  },
  media: { backgroundColor: '#27272A', borderRadius: 16, height: 300, width: '100%' as const },
  mediaFallback: { alignItems: 'center' as const, justifyContent: 'center' as const },
  titleRow: {
    alignItems: 'flex-start' as const,
    flexDirection: 'row' as const,
    gap: 12,
    justifyContent: 'space-between' as const,
  },
  title: {
    color: colors.foreground,
    flex: 1,
    fontFamily: 'DMSans-SemiBold',
    fontSize: 28,
    lineHeight: 34,
  },
  tags: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  tag: {
    backgroundColor: '#3F3F46',
    borderRadius: 7,
    color: '#E4E4E7',
    fontFamily: 'DMSans-Regular',
    fontSize: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  body: { borderTopColor: colors.border, borderTopWidth: 1, gap: 16, paddingTop: 16 },
  description: {
    color: colors.mutedForeground,
    fontFamily: 'DMSans-Regular',
    fontSize: 15,
    lineHeight: 23,
  },
  info: { alignItems: 'flex-start' as const, flexDirection: 'row' as const, gap: 10 },
  infoText: {
    color: colors.foreground,
    flex: 1,
    fontFamily: 'DMSans-Regular',
    fontSize: 14,
    lineHeight: 21,
  },
  sectionTitle: {
    color: colors.foreground,
    fontFamily: 'DMSans-SemiBold',
    fontSize: 18,
    marginTop: 4,
  },
  loading: {
    alignItems: 'center' as const,
    flex: 1,
    gap: 16,
    justifyContent: 'center' as const,
    padding: 32,
  },
  retry: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  retryText: { color: colors.primaryForeground, fontFamily: 'DMSans-Medium', fontSize: 14 },
} as const;
