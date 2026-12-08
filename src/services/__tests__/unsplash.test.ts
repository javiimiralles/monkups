import { describe, expect, it } from 'vitest'
import { orientationForRatio, searchUrl, toPhotos } from '../unsplash'

describe('orientationForRatio', () => {
  it('maps wide ratios and social cards to landscape', () => {
    expect(orientationForRatio('16:9')).toBe('landscape')
    expect(orientationForRatio('4:3')).toBe('landscape')
    expect(orientationForRatio('og')).toBe('landscape')
  })

  it('maps tall ratios and App Store presets to portrait', () => {
    expect(orientationForRatio('9:16')).toBe('portrait')
    expect(orientationForRatio('4:5')).toBe('portrait')
    expect(orientationForRatio('app-store-iphone')).toBe('portrait')
    expect(orientationForRatio('app-store-ipad')).toBe('portrait')
  })

  it('maps 1:1 to squarish', () => {
    expect(orientationForRatio('1:1')).toBe('squarish')
  })
})

describe('searchUrl', () => {
  it('encodes the query and defaults to landscape photos', () => {
    expect(searchUrl('blue sky & sea')).toBe(
      'https://api.unsplash.com/search/photos?query=blue+sky+%26+sea&per_page=12&orientation=landscape',
    )
  })

  it('passes portrait and squarish orientations when specified', () => {
    expect(searchUrl('minimal studio', 'portrait')).toBe(
      'https://api.unsplash.com/search/photos?query=minimal+studio&per_page=12&orientation=portrait',
    )
    expect(searchUrl('abstract', 'squarish')).toBe(
      'https://api.unsplash.com/search/photos?query=abstract&per_page=12&orientation=squarish',
    )
  })
})

describe('toPhotos', () => {
  it('maps API results to photos with referral attribution', () => {
    const json = {
      results: [
        {
          id: 'abc',
          urls: {
            raw: 'https://images.unsplash.com/photo-1?ixid=1',
            small: 'https://images.unsplash.com/photo-1?w=400',
          },
          user: { name: 'Ana Pérez', links: { html: 'https://unsplash.com/@ana' } },
          links: { download_location: 'https://api.unsplash.com/photos/abc/download?ixid=1' },
        },
      ],
    }
    expect(toPhotos(json)).toEqual([
      {
        id: 'abc',
        thumb: 'https://images.unsplash.com/photo-1?w=400',
        url: 'https://images.unsplash.com/photo-1?ixid=1&w=2400&q=80',
        credit: { name: 'Ana Pérez', link: 'https://unsplash.com/@ana?utm_source=monkups&utm_medium=referral' },
        downloadLocation: 'https://api.unsplash.com/photos/abc/download?ixid=1',
      },
    ])
  })

  it('returns no photos for an unexpected payload', () => {
    expect(toPhotos({})).toEqual([])
  })
})
