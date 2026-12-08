/**
 * What may be uploaded, and what each place in the console wants (W4.4). The one copy of these
 * numbers in the console; they follow `orchestrator/docs/team/media-specs.md`. OMS stays the
 * authority on every upload — these only save waiting for one to learn the answer.
 */
import type { MediaKind } from '@/api/media'

const MB = 1024 * 1024

const UPLOAD_RULES: Record<
  MediaKind,
  { types: string[]; extensions: string[]; maxBytes: number; names: string }
> = {
  IMAGE: {
    types: ['image/jpeg', 'image/png', 'image/webp'],
    extensions: ['.jpg', '.jpeg', '.png', '.webp'],
    maxBytes: 20 * MB,
    names: 'JPG, PNG or WebP',
  },
  VIDEO: {
    types: ['video/mp4'],
    extensions: ['.mp4'],
    maxBytes: 200 * MB,
    names: 'MP4 (H.264)',
  },
}

/** The file chooser's `accept`: the real types and extensions, never `image/*`. */
export function acceptFor(kinds: MediaKind[]): string {
  return kinds
    .flatMap((kind) => [...UPLOAD_RULES[kind].types, ...UPLOAD_RULES[kind].extensions])
    .join(',')
}

/** The quiet line under a drop area. */
export function limitsText(kinds: MediaKind[]): string {
  return kinds
    .map((kind) => `${UPLOAD_RULES[kind].names}, up to ${UPLOAD_RULES[kind].maxBytes / MB} MB`)
    .join(' · ')
}

/** Rounded up to one decimal, so a file just over the limit never reads as equal to it. */
function megabytes(bytes: number): string {
  return `${Math.ceil((bytes / MB) * 10) / 10} MB`
}

/** Why a file cannot be uploaded here, as a sentence naming the fix; null when it can. */
export function uploadRefusal(
  file: { name: string; type: string; size: number },
  kinds: MediaKind[]
): string | null {
  const kind = kinds.find((k) => UPLOAD_RULES[k].types.includes(file.type))
  if (kind) {
    const { maxBytes } = UPLOAD_RULES[kind]
    return file.size > maxBytes
      ? `This ${kind === 'IMAGE' ? 'image' : 'video'} is ${megabytes(file.size)}; the limit is ${megabytes(maxBytes)}`
      : null
  }

  // Windows often gives a HEIC file no type at all, so the extension is read too.
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : ''
  if (/^image\/hei[cf]/.test(file.type) || extension === 'heic' || extension === 'heif') {
    return 'iPhone photos (HEIC) are not accepted — export as JPG'
  }
  if (file.type === 'image/gif' || extension === 'gif') {
    return 'GIF is not accepted'
  }
  if (kinds.includes('VIDEO') && (file.type === 'video/quicktime' || extension === 'mov')) {
    return 'MOV is not accepted — export as MP4 (H.264)'
  }
  return `"${file.name}" is not accepted — choose ${kinds.map((k) => UPLOAD_RULES[k].names).join(', or ')}`
}

export interface MediaPlace {
  /** Shown beside the picker: what to make. */
  hint: string
  /** What an uploaded file is checked against; absent where the app does not show it. */
  check?: {
    /** The shape every recommendation for this place shares; nothing narrower is certain. */
    shape: 'square' | 'portrait' | 'portrait-or-square'
    /** The smallest recommended long edge for this place, per kind. */
    longEdge: Record<MediaKind, number>
  }
}

interface Size {
  width: number
  height: number
}

const PRODUCT: Size = { width: 2000, height: 2000 }
const CATEGORY_MAIN: Size = { width: 1200, height: 1640 }
const CATEGORY_SUB: Size = { width: 1200, height: 1200 }
const ICON: Size = { width: 600, height: 600 }
const POST: Size = { width: 1200, height: 1600 }
const STORY: Size = { width: 1080, height: 2340 }
const VIDEO: Size = { width: 1080, height: 1920 }
const BADGE: Size = { width: 512, height: 512 }

const px = ({ width, height }: Size) => `${width} × ${height} px`

function check(
  shape: NonNullable<MediaPlace['check']>['shape'],
  images: Size[],
  video?: Size
): MediaPlace['check'] {
  const longEdge = (size: Size) => Math.max(size.width, size.height)
  const image = Math.min(...images.map(longEdge))
  return { shape, longEdge: { IMAGE: image, VIDEO: video ? longEdge(video) : image } }
}

const NOT_SHOWN: MediaPlace = { hint: 'Not shown in the app yet.' }

export const MEDIA_PLACES = {
  productImage: {
    hint: `Square, ${px(PRODUCT)}, product centred. The first image is used across the app.`,
    check: check('square', [PRODUCT]),
  },
  variantImage: {
    hint: `Square, ${px(PRODUCT)}. Shown small in the cart and on orders — keep the pack large in the frame.`,
    check: check('square', [PRODUCT]),
  },
  categoryImage: {
    hint: `Main category: portrait cut-out, ${px(CATEGORY_MAIN)}. Sub-category: square, ${px(CATEGORY_SUB)}.`,
    check: check('portrait-or-square', [CATEGORY_MAIN, CATEGORY_SUB]),
  },
  blockIcon: {
    hint: `Square, ${px(ICON)}. Shown as a circle — keep the subject in the middle.`,
    check: check('square', [ICON]),
  },
  slideMedia: {
    hint: `Post or carousel: ${px(POST)} (3:4). Full-screen story: ${px(STORY)}. Video: ${px(VIDEO)}, MP4 (H.264); the frame at 1 second becomes the cover.`,
    check: check('portrait', [POST, STORY], VIDEO),
  },
  tierBadge: {
    hint: `Square, ${px(BADGE)}, transparent PNG.`,
    check: check('square', [BADGE]),
  },
  rewardPicture: {
    hint: `Square, ${px(ICON)}. Shown on the reward's card.`,
    check: check('square', [ICON]),
  },
  brandLogo: NOT_SHOWN,
  brandBanner: NOT_SHOWN,
  categoryBanner: NOT_SHOWN,
} satisfies Record<string, MediaPlace>

/** Within a fifth of 1:1 counts as square. */
const SQUARE_TOLERANCE = 1.2

/**
 * A gentle note when an uploaded file is far from what its place wants — never a refusal. Null
 * when it is fine, when the place has no recommendation, or when OMS measured no size.
 */
export function sizeNote(
  media: { kind?: MediaKind; width?: number | null; height?: number | null },
  place: MediaPlace | undefined
): string | null {
  const { width, height, kind = 'IMAGE' } = media
  if (!place?.check || !width || !height) {
    return null
  }
  const { shape, longEdge } = place.check
  const ratio = width / height
  const actual =
    ratio > SQUARE_TOLERANCE ? 'landscape' : ratio < 1 / SQUARE_TOLERANCE ? 'portrait' : 'square'
  const fits = shape === 'portrait-or-square' ? actual !== 'landscape' : actual === shape
  if (!fits) {
    const wanted = shape === 'portrait-or-square' ? 'portrait or square' : shape
    return `This is ${actual}; this place shows a ${wanted} ${kind === 'VIDEO' ? 'video' : 'picture'}`
  }
  if (Math.max(width, height) < longEdge[kind] / 2) {
    return 'Smaller than recommended — it may look soft'
  }
  return null
}
