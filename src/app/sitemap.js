export default function sitemap() {
  const baseUrl = 'https://www.cupangklaten.my.id';

  const routes = [
    '',
    '/stok',
    '/prestasi',
    '/daftar-peserta',
    '/top-spender',
    '/game',
    '/tips-perawatan',
    '/artikel',
    '/faq',
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'daily',
    priority: route === '' ? 1 : 0.8,
  }));

  return routes;
}
