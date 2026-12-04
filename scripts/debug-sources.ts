const probe = async (label: string, url: string, headers: Record<string, string> = {}) => {
  try {
    const r = await fetch(url, { headers });
    const t = await r.text();
    console.log(`${label}: ${r.status} ${r.headers.get('content-type')} ${t.slice(0, 160).replace(/\s+/g, ' ')}`);
  } catch (e) {
    console.log(`${label}: ERR ${e}`);
  }
};
await probe('itunes search IN', 'https://itunes.apple.com/search?term=dune&media=movie&entity=movie&limit=2&country=IN');
await probe('itunes search US', 'https://itunes.apple.com/search?term=dune&media=movie&limit=2&country=US');
await probe('itunes search US+UA', 'https://itunes.apple.com/search?term=dune&media=movie&limit=2', { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Mobile' });
await probe('tvmaze bb', 'https://api.tvmaze.com/shows/169?embed[]=cast&embed[]=images');
await probe('tvmaze bb enc', 'https://api.tvmaze.com/shows/169?embed%5B%5D=cast&embed%5B%5D=images');
const img = 'https://upload.wikimedia.org/wikipedia/en/a/a5/Grand_Theft_Auto_V.png';
await new Promise((r) => setTimeout(r, 3000));
await probe('wm okhttp', img, { 'User-Agent': 'okhttp/4.12.0' });
await probe('wm none', img);
await probe('wm proper UA', img, { 'User-Agent': 'Nextflix/1.0 (https://github.com/raghavvsobti/nextflixapp; raghav@example.com)' });
await probe('wm thumb 960', 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Taj_Mahal_%28Edited%29.jpeg/960px-Taj_Mahal_%28Edited%29.jpeg', { 'User-Agent': 'okhttp/4.12.0' });
await probe('wm thumb 1280', 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Taj_Mahal_%28Edited%29.jpeg/1280px-Taj_Mahal_%28Edited%29.jpeg', { 'User-Agent': 'okhttp/4.12.0' });
await probe('wiki film search', 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrsearch=dune%20part%20two%20film&gsrlimit=5&prop=description%7Cpageimages&pithumbsize=500&pilicense=any', { 'Api-User-Agent': 'Nextflix/1.0' });
await probe('gbooks', 'https://www.googleapis.com/books/v1/volumes?q=sapiens&maxResults=1');
