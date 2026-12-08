import { calls, json, resetFetch, respondWith } from '@/test/fake-fetch'
import { installRadixPolyfills } from '@/test/polyfills'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render as rtlRender, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BrandFormDialog } from '@/components/catalog/BrandFormDialog'
import { CategoryFormDialog } from '@/components/catalog/CategoryFormDialog'
import { ProductImagesTab } from '@/components/catalog/ProductImagesTab'
import { BlockFormDialog } from '@/components/content/BlockFormDialog'
import { SlideFormDialog } from '@/components/content/SlideFormDialog'
import { MediaUploader } from '@/components/media/MediaUploader'
import { MEDIA_PLACES, sizeNote } from '@/lib/media-rules'
import type { MediaKind } from '@/api/media'

// The signed PUT goes to the bucket over XHR; only that step is replaced.
vi.mock('@/api/media', async (original) => {
  const actual = await original<typeof import('@/api/media')>()
  return { ...actual, uploadMedia: vi.fn(actual.uploadMedia) }
})
const { uploadMedia } = await import('@/api/media')

installRadixPolyfills()

const MB = 1024 * 1024

function render(ui: React.ReactElement) {
  return rtlRender(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>
  )
}

function file(name: string, type: string, size = 1024) {
  const made = new File(['x'], name, { type })
  Object.defineProperty(made, 'size', { value: size })
  return made
}

/** `fireEvent`, not `user.upload`: a dropped file does not pass through `accept`. */
function choose(chosen: File) {
  fireEvent.change(screen.getByLabelText('File to upload'), { target: { files: [chosen] } })
}

beforeEach(() => {
  resetFetch()
  vi.mocked(uploadMedia).mockClear()
  respondWith(() => json(200, []))
})

describe('the file chooser', () => {
  it.each<[string, MediaKind[], string]>([
    ['images', ['IMAGE'], 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'],
    ['video', ['VIDEO'], 'video/mp4,.mp4'],
    [
      'both',
      ['IMAGE', 'VIDEO'],
      'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,video/mp4,.mp4',
    ],
  ])('offers only the accepted types for %s', (_, kinds, accept) => {
    render(<MediaUploader kinds={kinds} />)
    expect(screen.getByLabelText('File to upload')).toHaveAttribute('accept', accept)
  })

  it.each<[MediaKind[], string]>([
    [['IMAGE'], 'JPG, PNG or WebP, up to 20 MB'],
    [['VIDEO'], 'MP4 (H.264), up to 200 MB'],
    [['IMAGE', 'VIDEO'], 'JPG, PNG or WebP, up to 20 MB · MP4 (H.264), up to 200 MB'],
  ])('states the limits for %j', (kinds, line) => {
    render(<MediaUploader kinds={kinds} />)
    expect(screen.getByText(line)).toBeInTheDocument()
  })
})

describe('a file refused before any upload', () => {
  it.each([
    [file('IMG_1.HEIC', ''), 'iPhone photos (HEIC) are not accepted — export as JPG'],
    [file('clip.mov', 'video/quicktime'), 'MOV is not accepted — export as MP4 (H.264)'],
    [file('spin.gif', 'image/gif'), 'GIF is not accepted'],
    [file('big.jpg', 'image/jpeg', 34 * MB), 'This image is 34 MB; the limit is 20 MB'],
    [file('long.mp4', 'video/mp4', 250 * MB), 'This video is 250 MB; the limit is 200 MB'],
    [file('edge.png', 'image/png', 20 * MB + 1), 'This image is 20.1 MB; the limit is 20 MB'],
  ])('says why: %#', (chosen, sentence) => {
    render(<MediaUploader kinds={['IMAGE', 'VIDEO']} />)
    choose(chosen)

    expect(screen.getByRole('alert')).toHaveTextContent(sentence)
    expect(uploadMedia).not.toHaveBeenCalled()
    expect(calls.filter((c) => c.method !== 'GET')).toHaveLength(0)
  })

  it('refuses a dropped file the same way', () => {
    render(<MediaUploader kinds={['IMAGE']} />)
    fireEvent.drop(screen.getByText('Drop an image here, or'), {
      dataTransfer: { files: [file('clip.mp4', 'video/mp4')] },
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      '"clip.mp4" is not accepted — choose JPG, PNG or WebP'
    )
    expect(uploadMedia).not.toHaveBeenCalled()
  })

  it('lets a file at exactly the limit through', () => {
    vi.mocked(uploadMedia).mockReturnValueOnce(new Promise(() => {}))
    render(<MediaUploader kinds={['IMAGE']} />)
    choose(file('full.webp', 'image/webp', 20 * MB))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(uploadMedia).toHaveBeenCalledOnce()
  })
})

describe('the note after an upload', () => {
  async function uploaded(width: number, height: number) {
    vi.mocked(uploadMedia).mockResolvedValueOnce({
      id: 'm-1',
      kind: 'IMAGE',
      status: 'READY',
      filename: 'a.jpg',
      width,
      height,
    })
    const onUse = vi.fn()
    render(
      <MediaUploader
        kinds={['IMAGE']}
        place={MEDIA_PLACES.slideMedia}
        useLabel="Use this image"
        onUse={onUse}
      />
    )
    choose(file('a.jpg', 'image/jpeg'))
    await screen.findByTestId('uploaded-media')
  }

  it.each([
    [1600, 1200, 'This is landscape; this place shows a portrait picture'],
    [450, 600, 'Smaller than recommended — it may look soft'],
  ])('notes %i × %i and still lets it be used', async (width, height, note) => {
    await uploaded(width, height)
    expect(screen.getByRole('note')).toHaveTextContent(note)
    expect(screen.getByRole('button', { name: 'Use this image' })).toBeEnabled()
  })

  it('says nothing about a picture that fits', async () => {
    await uploaded(1200, 1600)
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('checks only what is certain for each place', () => {
    const image = (width: number, height: number) => ({ kind: 'IMAGE' as const, width, height })
    // A category may be main (portrait) or sub (square): only landscape is certainly wrong.
    expect(sizeNote(image(1200, 1200), MEDIA_PLACES.categoryImage)).toBeNull()
    expect(sizeNote(image(1200, 1640), MEDIA_PLACES.categoryImage)).toBeNull()
    expect(sizeNote(image(1640, 1200), MEDIA_PLACES.categoryImage)).toMatch(/landscape/)
    expect(sizeNote(image(2000, 2000), MEDIA_PLACES.productImage)).toBeNull()
    expect(sizeNote(image(999, 999), MEDIA_PLACES.productImage)).toMatch(/Smaller/)
    expect(sizeNote(image(10, 5), MEDIA_PLACES.brandLogo)).toBeNull()
  })
})

describe('each place says what to make', () => {
  const noop = () => {}
  const notShown = 'Not shown in the app yet.'

  it('product images, then variant images', () => {
    render(<ProductImagesTab productId="p-1" isSimple={false} variants={[{ id: 'v-1' }]} />)
    expect(
      screen.getByText(
        'Square, 2000 × 2000 px, product centred. The first image is used across the app.'
      )
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /variant images/i }))
    expect(
      screen.getByText(
        'Square, 2000 × 2000 px. Shown small in the cart and on orders — keep the pack large in the frame.'
      )
    ).toBeInTheDocument()
  })

  it('category image and banner', () => {
    render(<CategoryFormDialog open onOpenChange={noop} />)
    expect(
      screen.getByText(
        'Main category: portrait cut-out, 1200 × 1640 px. Sub-category: square, 1200 × 1200 px.'
      )
    ).toBeInTheDocument()
    expect(screen.getByText(notShown)).toBeInTheDocument()
  })

  it('brand logo and banner', () => {
    render(<BrandFormDialog open onOpenChange={noop} />)
    expect(screen.getAllByText(notShown)).toHaveLength(2)
  })

  it('content block icon', () => {
    render(<BlockFormDialog productId="p-1" open onOpenChange={noop} />)
    expect(
      screen.getByText('Square, 600 × 600 px. Shown as a circle — keep the subject in the middle.')
    ).toBeInTheDocument()
  })

  it('content slide media', () => {
    render(<SlideFormDialog productId="p-1" block={{ id: 'b-1' }} open onOpenChange={noop} />)
    expect(
      screen.getByText(
        'Post or carousel: 1200 × 1600 px (3:4). Full-screen story: 1080 × 2340 px. Video: 1080 × 1920 px, MP4 (H.264); the frame at 1 second becomes the cover.'
      )
    ).toBeInTheDocument()
  })
})
