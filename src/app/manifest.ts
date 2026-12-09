import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'GoStruc — Estimasi RAB Konstruksi',
    short_name: 'GoStruc',
    description: 'Estimasi RAB, AHSP, purchasing & manajemen proyek konstruksi.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#f1f2ee',
    theme_color: '#fd6701',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/gostruc-icon.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
