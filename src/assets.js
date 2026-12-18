// Gate the first simulation tick on actual local image loads. A broken
// WebView cache should produce a retry prompt, never an invisible fight.
const Assets = (() => {
  const list = ['actors', 'foes', 'sky', 'sky-ember', 'sky-moon', 'hills', 'gallery', 'city', 'spires',
    'stone', 'crest', 'relics', 'inscription', 'dais'];
  const images = {};
  const loading = document.getElementById('loading');
  const status = document.getElementById('load-status');
  const retry = document.getElementById('btn-retry');
  let remaining = list.length;
  retry.addEventListener('click', () => location.reload());
  for (const name of list) {
    const image = new Image();
    images[name] = image;
    image.onload = () => {
      if (--remaining === 0) loading.hidden = true;
    };
    image.onerror = () => {
      status.textContent = 'Не удалось загрузить графику';
      retry.hidden = false;
    };
    image.src = 'src/' + name + '.png';
  }
  return {images, get ready() { return remaining === 0; }};
})();
