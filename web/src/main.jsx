import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './style.css';
import { Matches } from './ui/matches.jsx';
import { Research } from './ui/research.jsx';
import { SystemsList, SystemDetail, Builder } from './ui/systems.jsx';
import { Coverage, Status } from './ui/coverage.jsx';
import { Detail } from './ui/detail.jsx';
import { Nesine, NesineReceive, NesineWait } from './ui/nesine.jsx';
import { loadIndex, DATA_BASE } from './data.js';
import { useAsync } from './ui/common.jsx';

const TABS = [['maclar', 'Maçlar', '⚽'], ['arastir', 'Araştır', '🔎'], ['sistemler', 'Sistemler', '🧮'], ['kapsam', 'Kapsam', '🌍'], ['durum', 'Durum', '📡']];

function useHash() {
  const [h, set] = useState(location.hash || '#/maclar');
  useEffect(() => { const f = () => { set(location.hash || '#/maclar'); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

function App() {
  const h = useHash();
  const [, route, arg] = h.split('/');
  const idx = useAsync(() => loadIndex().catch(() => null), []);
  useEffect(() => { if (route !== 'm') window.scrollTo(0, 0); }, [route, arg]);
  let page;
  if (route === 'm') page = <Detail id={decodeURIComponent(arg)} idx={idx.data} />;
  else if (route === 'arastir') page = <Research />;
  else if (route === 'sistemler') page = <SystemsList />;
  else if (route === 'sistem') page = <SystemDetail id={decodeURIComponent(arg)} />;
  else if (route === 'sistem-yeni') page = <Builder />;
  else if (route === 'kapsam') page = <Coverage />;
  else if (route === 'durum') page = <Status />;
  else if (route === 'nesine') page = <Nesine />;
  else if (route === 'nesine-bekle') page = <NesineWait />;
  else if (route === 'nesine-al') page = <NesineReceive key={h} raw={h.split('/').slice(2).join('/')} />;
  else page = <Matches />;
  const active = route === 'm' ? 'maclar' : route === 'sistem' || route === 'sistem-yeni' ? 'sistemler' : route?.startsWith('nesine') ? 'durum' : route || 'maclar';
  return (
    <div class="app">
      <header class="top">
        <b>Oran Araştırma</b>
        <span class="small">Araştırma aracıdır; kesin sonuç veya kazanç iddiası yoktur. 18+</span>
      </header>
      <main>{page}</main>
      {DATA_BASE.includes('raw.githubusercontent.com') ? null : <div class="small muted center">Veri adresi: {DATA_BASE}</div>}
      <nav class="bottom">
        {TABS.map(([k, l, i]) => <a href={`#/${k}`} class={active === k ? 'on' : ''}><span>{i}</span>{l}</a>)}
      </nav>
    </div>
  );
}

render(<App />, document.getElementById('app'));
