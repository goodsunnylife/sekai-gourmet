import { geoNaturalEarth1, geoPath, geoCentroid } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import world from 'world-atlas/countries-50m.json';
import { COUNTRIES, countryName, flag } from '../countries.ts';
import { getAll } from '../db.ts';
import type { Visit } from '../types.ts';
import { esc, stars } from '../util.ts';

type CountryFeature = Feature<Geometry, { name: string }>;

const W = 960;
const H = 500;
/** 地図上の面積がこれより小さい国（シンガポールなど）は丸印も描いてタップしやすくする */
const SMALL_AREA = 6;

const numericToAlpha2 = new Map(COUNTRIES.map((c) => [c.numeric, c.code]));
const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const features = (feature(topo, topo.objects.countries) as FeatureCollection<Geometry, { name: string }>).features as CountryFeature[];

export async function renderMap(root: HTMLElement, selected?: string): Promise<void> {
  const visits = await getAll<Visit>('visits');
  const byCountry = new Map<string, Visit[]>();
  for (const v of visits) byCountry.set(v.country, [...(byCountry.get(v.country) ?? []), v]);
  const total = COUNTRIES.length;

  root.innerHTML = `
    <header class="bar"><h1>世界地図</h1></header>
    <p class="summary"><strong class="big">${byCountry.size}</strong> か国 / 全${total}の国・地域・${visits.length} 店舗</p>
    <div class="map-wrap"><svg id="map" viewBox="0 0 ${W} ${H}" role="img" aria-label="食べた国の世界地図"></svg>
      <button class="btn small secondary map-reset" id="reset">全体</button></div>
    <p class="legend"><span class="sw lv1"></span>1店舗 <span class="sw lv2"></span>2店舗以上 <span class="sw lv0"></span>まだ</p>
    <div id="info"></div>
    <h2>食べた国</h2>
    <ul class="country-list">
      ${[...byCountry.entries()]
        .sort((a, b) => b[1].length - a[1].length || countryName(a[0]).localeCompare(countryName(b[0]), 'ja'))
        .map(([code, vs]) => `<li><button data-code="${code}">${flag(code)} ${esc(countryName(code))} <span class="sub">${vs.length}</span></button></li>`)
        .join('') || '<li class="sub">まだありません</li>'}
    </ul>`;

  const projection = geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], { type: 'Sphere' });
  const path = geoPath(projection);
  const svg = select(root.querySelector<SVGSVGElement>('#map')!);
  const g = svg.append('g');

  const level = (code: string | undefined) => {
    const n = code ? (byCountry.get(code)?.length ?? 0) : 0;
    return n === 0 ? 'lv0' : n === 1 ? 'lv1' : 'lv2';
  };

  g.append('path').attr('class', 'sphere').attr('d', path({ type: 'Sphere' }));
  g.selectAll('path.country')
    .data(features)
    .join('path')
    .attr('class', (f) => `country ${level(numericToAlpha2.get(String(f.id)))}`)
    .attr('data-code', (f) => numericToAlpha2.get(String(f.id)) ?? '')
    .attr('d', (f) => path(f));

  // 小さな国で、食べたことがある国には丸印を付ける
  const small = features.filter((f) => {
    const code = numericToAlpha2.get(String(f.id));
    return code && byCountry.has(code) && path.area(f) < SMALL_AREA;
  });
  g.selectAll('circle.dot')
    .data(small)
    .join('circle')
    .attr('class', (f) => `dot ${level(numericToAlpha2.get(String(f.id)))}`)
    .attr('data-code', (f) => numericToAlpha2.get(String(f.id)) ?? '')
    .attr('r', 4)
    .attr('cx', (f) => projection(geoCentroid(f))?.[0] ?? 0)
    .attr('cy', (f) => projection(geoCentroid(f))?.[1] ?? 0);

  // ピンチ・ドラッグで拡大
  const z = zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, 12])
    .translateExtent([[0, 0], [W, H]])
    .on('zoom', (e) => {
      g.attr('transform', e.transform.toString());
      g.selectAll<SVGCircleElement, unknown>('circle.dot').attr('r', 4 / e.transform.k);
      g.selectAll('path.country').attr('stroke-width', 0.5 / e.transform.k);
    });
  svg.call(z);
  root.querySelector('#reset')!.addEventListener('click', () => svg.call(z.transform, zoomIdentity));

  const info = root.querySelector<HTMLDivElement>('#info')!;
  const showInfo = (code: string) => {
    g.selectAll('.selected').classed('selected', false);
    g.selectAll(`[data-code="${code}"]`).classed('selected', true).raise();
    const vs = (byCountry.get(code) ?? []).sort((a, b) => b.date.localeCompare(a.date));
    info.innerHTML = `
      <div class="card info">
        <div class="grow">
          <div class="title">${flag(code)} ${esc(countryName(code))}</div>
          ${
            vs.length
              ? `<ul class="plain">${vs.map((v) => `<li><a href="#/visit/${v.id}">${esc(v.shopName)}</a> <span class="sub">${esc(v.date)} ${stars(v.rating)}</span></li>`).join('')}</ul>`
              : '<div class="sub">まだ食べていません。</div>'
          }
        </div>
      </div>`;
  };

  svg.on('click', (e: MouseEvent) => {
    const code = (e.target as Element).getAttribute('data-code');
    if (code) showInfo(code);
  });
  root.querySelectorAll<HTMLButtonElement>('.country-list button').forEach((b) =>
    b.addEventListener('click', () => {
      showInfo(b.dataset.code!);
      root.querySelector('.map-wrap')!.scrollIntoView({ behavior: 'smooth' });
    }),
  );
  if (selected) showInfo(selected);
}
