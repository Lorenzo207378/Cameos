import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { createServer } from 'vite';

// Run the actual React component in Chrome: DOM geometry and ResizeObserver cannot be checked with model mocks.
const projectPath = fileURLToPath(new URL('../', import.meta.url));
const harnessPath = '/Cameos/__test_carousel_loading';
const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"></head><body style="margin:0">
<div id="root"></div><script type="module">
import React, { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '/src/index.css';
import Carousel from '/src/components/Carousel.jsx';
import MediaCarousel from '/src/components/media/MediaCarousel.jsx';
import CastCarousel from '/src/components/media/CastCarousel.jsx';
import TVSeasonSelection from '/src/components/tv/TVSeasonSelection.jsx';
import TVSeasonsSection from '/src/components/tv/TVSeasonsSection.jsx';
import { DeviceProvider } from '/src/contexts/DeviceContext.jsx';
import TrendingMediaCardSlider from '/src/components/media/TrendingMediaCardSlider.jsx';
import { Movie } from '/src/models/Movie.js';
import { Season } from '/src/models/Season.js';
import { buildMediaReference } from '/src/utils/media/mediaReference.js';
import { Cameo } from '/src/models/Cameo.js';
import { LanguageProvider, useTranslation } from '/src/contexts/LanguageContext.jsx';
import { AuthContext } from '/src/contexts/AuthContext.jsx';
import { useGoBack } from '/src/utils/dom/domUtils.js';
import CarouselHeading from '/src/components/CarouselHeading.jsx';
import Navbar from '/src/components/navbar/Navbar.jsx';
import MediaProvidersSection from '/src/components/media/MediaProvidersSection.jsx';
import PersonFilmography from '/src/components/person/PersonFilmography.jsx';
/** @type {(type: string|React.JSXElementConstructor<any>, props: Object|null, ...children: React.ReactNode[]) => React.ReactElement} */
const h = React.createElement;
const root = createRoot(document.getElementById('root'));
let generation = 0;
let stats = {calls:0,inFlight:0,maxInFlight:0};
window.mountBackNavigation = (index, fallback) => {
  const previousState = window.history.state;
  window.history.replaceState({...previousState,idx:index},'');
  window.restoreBackNavigation = () => window.history.replaceState(previousState,'');
  function BackNavigation() {
    const goBack = useGoBack(fallback);
    const {pathname} = useLocation();
    return h('button',{id:'go-back',onClick:goBack},pathname);
  }
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,
    {initialEntries:['/previous','/detail'],initialIndex:1},h(BackNavigation))));
};
window.mountSearchNavigation = origin => {
  const previousState = window.history.state;
  window.history.replaceState({...previousState,idx:origin.includes('/search') ? 0 : 1},'');
  window.restoreSearchNavigation = () => window.history.replaceState(previousState,'');
  function SearchNavigation() {
    const location = useLocation();
    const goBack = useGoBack('/Cameos/movies');
    window.navigateSearchFixture = useNavigate();
    return h(React.Fragment,null,h(AuthContext.Provider,{value:{user:null,loading:false}},h(Navbar,{className:'sticky-top w-100'})),
      h('button',{id:'search-back',onClick:goBack},'Back'),
      h('output',{id:'search-location'},location.pathname+location.search+location.hash));
  }
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,{initialEntries:[origin]},
    h(DeviceProvider,null,h(SearchNavigation)))));
};
window.mountProviders = async (empty = false) => {
  await import('bootstrap-icons/font/bootstrap-icons.css');
  const provider = {provider_id:1,provider_name:'Provider One'};
  const store = {provider_id:2,provider_name:'Amazon Video'};
  const excluded = {provider_id:3,provider_name:'Prime Video with Ads'};
  const data = empty ? {} : {flatrate:[provider,excluded],free:[provider,store,excluded],ads:[provider,store],rent:[provider],buy:[provider]};
  function ProvidersFixture() {
    const [mounted,setMounted] = useState(true);
    window.unmountProviders = () => setMounted(false);
    const media = new Movie({ watchProviders: { IT: data } });
    return h(React.Fragment,null,
      h('div',{id:'inline-providers'},h(MediaProvidersSection,{media})),
      mounted && h(MediaProvidersSection,{media,isModal:true}),
      mounted && h(MediaProvidersSection,{media,isModal:true}));
  }
  root.render(h(StrictMode,{key:++generation},h(ProvidersFixture)));
};
window.mountSeasonTimerFixture = () => {
  function SeasonFixtureContainer() {
    const [mounted, setMounted] = useState(true);
    window.unmountSeasonFixture = () => setMounted(false);
    return mounted ? h(TVSeasonSelection, {
      seasonsCount: 30,
      selectedSeasonNumber: 1,
      onSelectSeason: () => {},
      className: 'w-100 justify-content-center align-items-center'
    }) : null;
  }
  root.render(h(StrictMode, { key: ++generation }, h(SeasonFixtureContainer)));
};
window.mountStrictModeLifecycleFixture = async () => {
  const { UserViewModel } = await import('/src/viewmodel/user/UserViewModel.js');
  const { useViewModel } = await import('/src/viewmodel/useViewModel.js');
  window.strictInstances = [];
  function StrictLifecycleComponent({ label }) {
    const bound = useViewModel(() => {
      const vm = new UserViewModel();
      vm.syncFromUser({ uid: 'user_strict_1', email: 'strict@test.app' });
      window.strictInstances.push(vm);
      return vm;
    });
    window.strictViewModel = bound.viewModel;
    return h('div', { id: 'strict-lifecycle-fixture' },
      h('span', { id: 'strict-label' }, label),
      h('span', { id: 'user-uid' }, bound.currentUser?.uid || 'none'),
      h('span', { id: 'user-loading' }, String(bound.loading)),
      h('button', {
        id: 'trigger-set-state',
        onClick: () => bound.setState({ loading: true })
      }, 'SetState')
    );
  }
  function StrictFixtureContainer() {
    const [mounted, setMounted] = useState(true);
    const [label, setLabel] = useState('initial');
    window.rerenderStrictFixture = () => setLabel('updated');
    window.unmountStrictFixture = () => setMounted(false);
    return mounted ? h(StrictLifecycleComponent, { label }) : null;
  }
  root.render(h(StrictMode, { key: ++generation }, h(StrictFixtureContainer)));
};
window.mountAuthLifecycleFixture = async () => {
  const [{ AuthProvider, useAuth }, { AuthRepository }, authMock] = await Promise.all([
    import('/src/contexts/AuthContext.jsx'),
    import('/src/repository/auth/AuthRepository.js'),
    import('/scripts/fixtures/auth-session.js')
  ]);
  window.authMock = authMock;
  window.authMock.changeUser('A');
  const authRepository = new AuthRepository(authMock.authBackend, authMock.userRepository);
  function SessionState() {
    const context = useAuth();
    window.updateAuthProfile = context.updateUserProfile;
    return h('output', { id: 'auth-state' }, JSON.stringify({
      uid: context.user?.uid || null, profile: context.userProfile, loading: context.loading
    }));
  }
  function SessionFixture() {
    const [mounted, setMounted] = useState(true);
    window.unmountAuthFixture = () => setMounted(false);
    return mounted ? h(AuthProvider, { repository: authRepository }, h(SessionState)) : null;
  }
  root.render(h(StrictMode, { key: ++generation }, h(SessionFixture)));
};
const fixtureItem = id => ({id, mediaType:'movie', title:'Film '+id, name:'Person '+id, character:'Regia / Regia'});
function Fixture(config) {
  const [fixtureStats] = useState(() => stats);
  const [items, setItems] = useState(() => Array.from({length:config.initial}, (_, id) => fixtureItem(id+1)));
  const [loading, setLoading] = useState(Boolean(config.loading));
  const [hasMore, setHasMore] = useState(config.hasMore !== false);
  window.finishLoading = () => setLoading(false);
  const onLoadMore = async () => {
    fixtureStats.calls++;
    fixtureStats.inFlight++;
    fixtureStats.maxInFlight = Math.max(fixtureStats.maxInFlight, fixtureStats.inFlight);
    setLoading(true);
    await new Promise(resolve => setTimeout(resolve, config.delay || 50));
    if (!config.noProgress) setItems(previous => [...previous, ...Array.from({length:config.batch || 1}, (_, index) => fixtureItem(previous.length+index+1))]);
    if (fixtureStats.calls >= (config.maxLoads ?? Infinity)) setHasMore(false);
    fixtureStats.inFlight--;
    setLoading(false);
  };
  const shared = {onLoadMore,hasMore,isLoadingMore:loading};
  const carousel = config.media
    ? h(MediaCarousel, {...shared,title:'Film',items})
    : config.cast ? h(CastCarousel, config.localPagination ? {title:'Cast',cast:items,showRoles:config.showRoles} : {...shared,title:'Registi',cast:items,showRoles:config.showRoles})
    : h(Carousel, {...shared,header:h('h2',null,'Film'),itemCount:items.length},
        ...items.map(item => h('div',{key:item.id,'data-id':item.id,style:{flex:'0 0 150px',width:150,height:60,scrollSnapAlign:'start',scrollMarginInlineStart:item.id === 1 ? '12px' : undefined}},item.title)),
        loading && h('div',{className:'carousel-loading',style:{flex:'0 0 150px'}},'Loading'));
  return h('div',{className:config.cast ? 'carousel-page-padding' : undefined,style:{padding:config.cast ? undefined : '0 20px','--media-card-width':'150px'}},carousel);
}
window.mountFixture = config => {
  stats = {calls:0,inFlight:0,maxInFlight:0};
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,h(Fixture,config))));
};
window.mountTouchWidget = kind => {
  const widget = kind === 'seasons'
    ? h(TVSeasonSelection,{seasonsCount:30,onSelectSeason:()=>{},className:'w-100 justify-content-center align-items-center'})
    : h(TrendingMediaCardSlider,{items:[1,2,3].map(id=>new Movie({id,title:'Swipe Film '+id,release_date:'2020-01-01'}))});
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,widget)));
};
window.mountTrendingEdgeFixture = () => {
  window.trendingRetries = 0;
  function TrendingEdgeFixture() {
    const [items, setItems] = useState(() => [1,2,3,4,5].map(id => new Movie({
      id,
      title:'Trend '+id,
      overview:'Trama estesa per Trend '+id,
      release_date:'2020-01-01'
    })));
    const [error, setError] = useState(null);
    const navigate = useNavigate();
    window.setTrendingItems = setItems;
    window.setTrendingError = setError;
    window.navigateTrendingTest = navigate;
    return h(DeviceProvider,null,h(Routes,null,
      h(Route,{path:'/',element:h(TrendingMediaCardSlider,{
        items,
        error,
        onRetry:() => {
          window.trendingRetries++;
          setError(null);
          setItems([new Movie({id:99,title:'Recovered Trend',overview:'Trama recuperata',release_date:'2020-01-01'})]);
        }
      })}),
      h(Route,{path:'/Cameos/movie/:id',element:h('div',{id:'trending-detail-route'},'Detail Route')})
    ));
  }
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,{initialEntries:['/']},h(TrendingEdgeFixture))));
};
window.mountMoviesRetryAndRevisit = async () => {
  const [{default:Movies},viewModels,{AuthContext}] = await Promise.all([
    import('/src/pages/Movies.jsx'),import('/src/viewmodel/useViewModel.js'),
    import('/src/contexts/AuthContext.jsx')]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedMovieViewModel();
  let failWar = true;
  window.moviesEdgeStats = { warCalls: 0 };
  window.recoverMoviesSections = () => { failWar = false; };
  const isEn = (lang) => String(lang || '').startsWith('en');
  const media = (prefix, id, lang) => new Movie({id,title:prefix+(isEn(lang)?' EN ':' IT ')+id,release_date:'2099-01-01',status:'Planned'});
  vm.repository = {
    getTrendingMovies: async ({language}={}) => ({results:[1,2].map(id => new Movie({id,title:(isEn(language)?'Trend EN ':'Trend IT ')+id,release_date:'2020-01-01'}))}),
    getUpcomingMovies: async ({page,language}) => ({results:Array.from({length:12},(_,i)=>media('Upcoming',page*100+i,language)),page,total_pages:2}),
    getMoviesByCategory: async (key,{page,language}) => {
      if (key === 'war') {
        window.moviesEdgeStats.warCalls++;
        if (failWar) throw new Error('War unavailable');
      }
      return {results:Array.from({length:12},(_,i)=>media(key,page*100+i,language)),page,total_pages:2};
    }
  };
  function MoviesContainer() {
    const [mounted, setMounted] = useState(true);
    const { setLanguage } = useTranslation();
    window.toggleMoviesMount = setMounted;
    window.switchMoviesLanguage = setLanguage;
    return mounted ? h(Movies) : h('div',{id:'other-page'},'Detail');
  }
  window.restoreMoviesEdge = () => {
    viewModels.resetSharedViewModels();
  };
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,
    h(LanguageProvider,{userProfile:{language:'it'}},
      h(AuthContext.Provider,{value:{user:null,userProfile:null}},
        h(DeviceProvider,null,h(MoviesContainer)))))));
};
window.mountSeriesRetryAndRevisit = async () => {
  const [{default:TVSeries},viewModels,{AuthContext},{Series}] = await Promise.all([
    import('/src/pages/TVSeries.jsx'),import('/src/viewmodel/useViewModel.js'),
    import('/src/contexts/AuthContext.jsx'),import('/src/models/Series.js')]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedSeriesViewModel();
  let failSoap = true;
  window.seriesEdgeStats = { soapCalls: 0 };
  window.recoverSeriesSections = () => { failSoap = false; };
  const isEn = (lang) => String(lang || '').startsWith('en');
  const item = (prefix, id, lang) => new Series({id,name:prefix+(isEn(lang)?' EN ':' IT ')+id,first_air_date:'2099-01-01',status:'Planned'});
  vm.repository = {
    getTrendingSeries: async ({language}={}) => ({results:[1,2].map(id => new Series({id,name:(isEn(language)?'Series Trend EN ':'Serie Trend IT ')+id,first_air_date:'2020-01-01'}))}),
    getUpcomingSeries: async ({page,language}) => ({results:Array.from({length:12},(_,i)=>item('Upcoming',page*100+i,language)),page,total_pages:2}),
    getSeriesByCategory: async (key,{page,language}) => {
      if (key === 'soap') {
        window.seriesEdgeStats.soapCalls++;
        if (failSoap) throw new Error('Soap unavailable');
      }
      return {results:Array.from({length:12},(_,i)=>item(key,page*100+i,language)),page,total_pages:2};
    }
  };
  function SeriesContainer() {
    const [mounted, setMounted] = useState(true);
    const { setLanguage } = useTranslation();
    window.toggleSeriesMount = setMounted;
    window.switchSeriesLanguage = setLanguage;
    return mounted ? h(TVSeries) : h('div',{id:'other-page'},'Detail');
  }
  window.restoreSeriesEdge = () => {
    viewModels.resetSharedViewModels();
  };
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,
    h(LanguageProvider,{userProfile:{language:'it'}},
      h(AuthContext.Provider,{value:{user:null,userProfile:null}},
        h(DeviceProvider,null,h(SeriesContainer)))))));
};
window.mountSeason = (count, loading = false, { seasonsCount = 1, withTrailer = false } = {}) => {
  const episodes = Array.from({length:count}, (_, i) => ({id:i+1,episodeNumber:i+1,name:'Episodio '+(i+1),
    overview:'Trama di prova per verificare la disposizione degli episodi.',airDate:'2026-01-01',voteAverage:8,runtime:45}));
  const series = {
    id: 1,
    numberOfSeasons: seasonsCount,
    ...(withTrailer ? { getBackdropUrl: () => 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="%231e3a5f"/></svg>' } : {})
  };
  const currentSeason = new Season({
    seriesId: 1,
    seasonNumber: 1,
    episodes,
    ...(withTrailer ? {
      videos: { results: [{ key: 'test123', site: 'YouTube', type: 'Trailer', official: true, iso_639_1: 'it', name: 'Trailer S1' }] }
    } : {})
  });
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,
    h(AuthContext.Provider,{value:{user:null,userProfile:null,loading:false}},h(DeviceProvider,null,
      h('main',{style:{padding:'0 20px'}},
        h(TVSeasonsSection,{series,onSelectSeason:()=>{},currentSeason,isLoadingEpisodes:loading,className:'mb-5'}),
        h(CastCarousel,{cast:[{id:1,name:'Attore'}],title:'Cast Principale'})))))));
};
window.seasonGeometry = () => {
  const sec = document.querySelector('.tv-seasons-section');
  const area = document.querySelector('.tv-episodes-content-area');
  const track = document.querySelector('.tv-episodes-scroll-container');
  const cast = document.querySelector('.responsive-carousel');
  const nextEl = sec?.nextElementSibling || cast;
  const padBottom = track ? (parseFloat(getComputedStyle(track).paddingBottom) || 0) : 0;
  const sectionBottom = sec ? sec.getBoundingClientRect().bottom : area.getBoundingClientRect().bottom;
  return {height:area.clientHeight,limit:parseFloat(getComputedStyle(area).maxHeight),
    maxHeight:getComputedStyle(area).maxHeight,
    overflowY:track ? getComputedStyle(track).overflowY : null,
    gap:Math.round(nextEl.getBoundingClientRect().top-sectionBottom),
    unused:track ? area.getBoundingClientRect().bottom-Math.min(track.getBoundingClientRect().bottom,track.lastElementChild.getBoundingClientRect().bottom+padBottom) : 0,
    scrollable:track ? track.scrollHeight>track.clientHeight : false};
};
window.mountProfileLayoutFixture = async ({
  visitorUid = null,
  initialEntry = null,
  watchlistOverride = null,
  guest = false,
  delayedMediaTypes = null
} = {}) => {
  const [{ default: Profile }, { default: ProfileMediaCategory }, { resetSharedViewModels }, { userRepository }, { movieRepository }, { seriesRepository }, { User }, { Series }, { Season }, { Episode }] = await Promise.all([
    import('/src/pages/Profile.jsx'),
    import('/src/pages/ProfileMediaCategory.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/repository/user/UserRepository.js'),
    import('/src/repository/movies/MovieRepository.js'),
    import('/src/repository/series/SeriesRepository.js'),
    import('/src/models/User.js'),
    import('/src/models/Series.js'),
    import('/src/models/Season.js'),
    import('/src/models/Episode.js')
  ]);
  resetSharedViewModels();
  if (!window.__origProfileRepo) {
    window.__origProfileRepo = {
      getUser: userRepository.getUser,
      getVisitorProfile: userRepository.getVisitorProfile,
      updateUser: userRepository.updateUser,
      getMovieDetails: movieRepository.getMovieDetails,
      getSeriesDetails: seriesRepository.getSeriesDetails,
      getSeasonDetails: seriesRepository.getSeasonDetails,
      getEpisodeDetails: seriesRepository.getEpisodeDetails
    };
  }
  window.__profileCounters = { getUser: 0, getVisitorProfile: 0, mediaCalls: 0, updateUser: 0 };
  const watchlistRefs = [
    { targetKey: 'episode:1418:3:16', id: 'episode:1418:3:16', mediaType: 'episode', mediaId: 1418, seasonNumber: 3, episodeNumber: 16 },
    { targetKey: 'movie:10', id: 'movie:10', mediaType: 'movie', mediaId: 10, seasonNumber: null, episodeNumber: null },
    { targetKey: 'tv:20', id: 'tv:20', mediaType: 'tv', mediaId: 20, seasonNumber: null, episodeNumber: null },
    { targetKey: 'season:30:2', id: 'season:30:2', mediaType: 'season', mediaId: 30, seasonNumber: 2, episodeNumber: null },
    { targetKey: 'movie:11', id: 'movie:11', mediaType: 'movie', mediaId: 11, seasonNumber: null, episodeNumber: null },
    { targetKey: 'movie:12', id: 'movie:12', mediaType: 'movie', mediaId: 12, seasonNumber: null, episodeNumber: null },
    { targetKey: 'tv:21', id: 'tv:21', mediaType: 'tv', mediaId: 21, seasonNumber: null, episodeNumber: null },
    { targetKey: 'episode:1396:5:14', id: 'episode:1396:5:14', mediaType: 'episode', mediaId: 1396, seasonNumber: 5, episodeNumber: 14 }
  ];
  const imgIt = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2210%22%20height%3D%2210%22%20id%3D%22it%22%2F%3E';
  const imgEn = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2210%22%20height%3D%2210%22%20id%3D%22en%22%2F%3E';
  const resolvedPool = new Map([
    ['episode:1418:3:16', new Episode({
      id: 501,
      seriesId: 1418,
      seriesName: 'The Big Bang Theory',
      seasonNumber: 3,
      episodeNumber: 16,
      name: "L'acquisizione di Excelsior e una lunghissima avventura nel negozio di fumetti",
      stillUrl: imgIt,
      airDate: '2010-03-01',
      voteAverage: 8.6
    })],
    ['episode:1396:5:14', new Episode({
      id: 502,
      seriesId: 1396,
      seriesName: 'Breaking Bad',
      seasonNumber: 5,
      episodeNumber: 14,
      name: 'Ozymandias',
      stillUrl: imgIt,
      airDate: '2013-09-15',
      voteAverage: 9.8
    })],
    ['movie:10', new Movie({
      id: 10,
      title: 'Film Profilo',
      posterUrl: imgIt,
      release_date: '2024-01-01',
      vote_average: 8.2
    })],
    ['movie:11', new Movie({ id: 11, title: 'Film Secondo', posterUrl: imgIt, release_date: '2023-05-01', vote_average: 7.9 })],
    ['movie:12', new Movie({ id: 12, title: 'Film Terzo', posterUrl: imgIt, release_date: '2022-08-01', vote_average: 8.0 })],
    ['tv:20', new Series({ id: 20, name: 'Serie Profilo', posterUrl: imgIt, first_air_date: '2022-01-01', numberOfSeasons: 3, vote_average: 8.5 })],
    ['tv:21', new Series({ id: 21, name: 'Altra Serie', posterUrl: imgIt, first_air_date: '2021-01-01', numberOfSeasons: 2, vote_average: 8.1 })],
    ['season:30:2', new Season({ id: 301, seriesId: 30, seriesName: 'Stagione Serie', seasonNumber: 2, posterUrl: imgIt, airDate: '2023-01-01', voteAverage: 8.7 })]
  ]);
  const localizedEntity = (item, language) => {
    if (!item || !String(language || '').toLowerCase().startsWith('en')) return item;
    if (item.mediaType === 'episode' && item.seriesId === 1418) {
      return new Episode({ ...item, name: 'The Excelsior Acquisition', stillUrl: imgEn });
    }
    if (item.mediaType === 'movie' && item.id === 10) {
      return new Movie({ ...item, title: 'Profile Movie EN', posterUrl: imgEn });
    }
    return item;
  };
  const delayedSet = new Set(delayedMediaTypes || []);
  const pendingDelayed = [];
  window.resolveDelayedProfileMedia = () => {
    while (pendingDelayed.length) pendingDelayed.shift()();
  };
  const waitIfDelayed = (type) => (
    delayedSet.has(type) ? new Promise((resolve) => pendingDelayed.push(resolve)) : Promise.resolve()
  );
  const activeWatchlist = watchlistOverride !== null ? watchlistOverride : watchlistRefs;
  const mockUser = new User({
    uid: 'u_profile_test',
    username: 'Lorenzo',
    email: 'lorenzo@cameos.app',
    friends: ['f1', 'f2', 'f3'],
    watchlist: activeWatchlist,
    favorites: [watchlistRefs[0], watchlistRefs[1]],
    watched: [watchlistRefs[3], watchlistRefs[7]],
    reviews: [
      { id: 'r1', mediaType: 'movie', mediaId: 10, targetKey: 'movie:10', mediaTitle: 'Film Profilo', rating: 4.5, text: 'Ottimo cameo.', createdAt: '2026-12-20T10:00:00.000Z' },
      { id: 'r2', mediaType: 'episode', mediaId: 1396, seasonNumber: 5, episodeNumber: 14, targetKey: 'episode:1396:5:14', mediaTitle: 'Breaking Bad', rating: 5, text: 'Episodio perfetto.', createdAt: '2026-12-21T12:00:00.000Z' }
    ]
  });
  const targetUser = visitorUid
    ? new User({
      uid: visitorUid,
      username: 'Marco',
      email: 'marco@cameos.app',
      friends: ['u_profile_test', 'f2'],
      watchlist: activeWatchlist,
      favorites: [watchlistRefs[0]],
      watched: [watchlistRefs[3]],
      reviews: [{ id: 'r_v1', targetKey: 'movie:10', rating: 8, text: 'Recensione privata visitatore.' }]
    })
    : mockUser;
  userRepository.getUser = async () => {
    window.__profileCounters.getUser += 1;
    return targetUser;
  };
  userRepository.getVisitorProfile = async () => {
    window.__profileCounters.getVisitorProfile += 1;
    return targetUser;
  };
  userRepository.updateUser = async () => {
    window.__profileCounters.updateUser += 1;
    return targetUser;
  };
  movieRepository.getMovieDetails = async ({ movieId, language }) => {
    window.__profileCounters.mediaCalls += 1;
    await waitIfDelayed('movie');
    return localizedEntity(resolvedPool.get('movie:' + movieId), language);
  };
  seriesRepository.getSeriesDetails = async ({ seriesId, language }) => {
    window.__profileCounters.mediaCalls += 1;
    await waitIfDelayed('tv');
    return localizedEntity(resolvedPool.get('tv:' + seriesId) || null, language);
  };
  seriesRepository.getSeasonDetails = async ({ seriesId, seasonNumber, language }) => {
    window.__profileCounters.mediaCalls += 1;
    await waitIfDelayed('season');
    return localizedEntity(resolvedPool.get('season:' + seriesId + ':' + seasonNumber), language);
  };
  seriesRepository.getEpisodeDetails = async ({ seriesId, seasonNumber, episodeNumber, language }) => {
    window.__profileCounters.mediaCalls += 1;
    await waitIfDelayed('episode');
    return localizedEntity(resolvedPool.get('episode:' + seriesId + ':' + seasonNumber + ':' + episodeNumber), language);
  };
  window.restoreProfileLayoutFixture = () => {
    window.resolveDelayedProfileMedia?.();
    delete window.resolveDelayedProfileMedia;
    resetSharedViewModels();
    if (!window.__origProfileRepo) return;
    userRepository.getUser = window.__origProfileRepo.getUser;
    userRepository.getVisitorProfile = window.__origProfileRepo.getVisitorProfile;
    userRepository.updateUser = window.__origProfileRepo.updateUser;
    movieRepository.getMovieDetails = window.__origProfileRepo.getMovieDetails;
    seriesRepository.getSeriesDetails = window.__origProfileRepo.getSeriesDetails;
    seriesRepository.getSeasonDetails = window.__origProfileRepo.getSeasonDetails;
    seriesRepository.getEpisodeDetails = window.__origProfileRepo.getEpisodeDetails;
    delete window.__origProfileRepo;
    delete window.__profileCounters;
  };
  const routeEntry = initialEntry || (visitorUid ? '/Cameos/profile/' + visitorUid : '/Cameos/profile');
  const authValue = guest
    ? { user: null, userProfile: null, loading: false, logout: async () => {}, updateUserProfile: async () => null }
    : { user: mockUser, userProfile: mockUser, loading: false, logout: async () => {}, updateUserProfile: async (patch) => new User({ ...mockUser, ...patch }) };
  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [routeEntry] },
    h(LanguageProvider, { userProfile: { language: 'it' } },
      h(AuthContext.Provider, { value: authValue },
        h(DeviceProvider, null, h(Routes, null,
          h(Route, { path: '/Cameos/profile', element: h(Profile) }),
          h(Route, { path: '/Cameos/profile/:uid', element: h(Profile) }),
          h(Route, { path: '/Cameos/profile/collection/:collection', element: h(ProfileMediaCategory) }),
          h(Route, { path: '/Cameos/profile/:uid/collection/:collection', element: h(ProfileMediaCategory) })
        )))))));
};
window.mountFriendsLayoutFixture = async () => {
  const [{ default: Friends }, { default: SearchFriends }, { socialRepository }, { User }, { FriendRequest }, { NetworkProvider }] = await Promise.all([
    import('/src/pages/Friends.jsx'),
    import('/src/pages/SearchFriends.jsx'),
    import('/src/repository/social/SocialRepository.js'),
    import('/src/models/User.js'),
    import('/src/models/FriendRequest.js'),
    import('/src/contexts/NetworkContext.jsx')
  ]);
  if (!window.__origFriendsRepo) {
    window.__origFriendsRepo = {
      getFriendsProfiles: socialRepository.getFriendsProfiles,
      getIncomingFriendRequests: socialRepository.getIncomingFriendRequests,
      getOutgoingFriendRequests: socialRepository.getOutgoingFriendRequests,
      sendFriendRequest: socialRepository.sendFriendRequest,
      searchUsersByUsername: socialRepository.searchUsersByUsername
    };
  }
  window.__friendsFixtureCounters = { loads: 0, searches: 0 };
  const mockFriends = Array.from({ length: 15 }, (_, idx) => new User({
    uid: 'fr_' + idx,
    username: 'Amico ' + (idx + 1),
    email: 'amico' + (idx + 1) + '@cameos.app',
    friends: ['u_friends_test']
  }));
  const mockUser = new User({
    uid: 'u_friends_test',
    username: 'Lorenzo',
    email: 'lorenzo@cameos.app',
    friends: mockFriends.map((f) => f.uid)
  });
  socialRepository.getFriendsProfiles = async () => {
    window.__friendsFixtureCounters.loads += 1;
    return mockFriends;
  };
  socialRepository.getIncomingFriendRequests = async () => [];
  socialRepository.getOutgoingFriendRequests = async () => [];
  socialRepository.sendFriendRequest = (fromUid, toUid) => new Promise((resolve) => {
    window.finishFriendRequest = () => resolve(new FriendRequest({
      id: fromUid + '_' + toUid,
      fromUid,
      toUid,
      toUsername: 'MarcoFound',
      createdAt: '2026-04-10T10:00:00.000Z'
    }));
  });
  socialRepository.searchUsersByUsername = async () => {
    window.__friendsFixtureCounters.searches += 1;
    return [new User({ uid: 'u_found_1', username: 'MarcoFound' })];
  };
  window.restoreFriendsLayoutFixture = () => {
    window.setCameosOffline(null);
    delete window.finishFriendRequest;
    if (!window.__origFriendsRepo) return;
    Object.assign(socialRepository, window.__origFriendsRepo);
    delete window.__origFriendsRepo;
    delete window.__friendsFixtureCounters;
  };
  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: ['/Cameos/friends'] },
    h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(AuthContext.Provider, { value: { user: mockUser, userProfile: mockUser, loading: false, logout: async () => {}, syncProfileFriends: () => {} } },
          h(DeviceProvider, null, h(Routes, null,
            h(Route, { path: '/Cameos/friends', element: h(Friends) },
              h(Route, { path: 'search', element: h(SearchFriends) }))
          ))))))));
};
window.mountCameoCarouselValidationFixture = async () => {
  await Promise.all([import('/src/index.css'), import('bootstrap-icons/font/bootstrap-icons.css')]);
  const { default: CameoCarousel } = await import('/src/components/cameo/CameoCarousel.jsx');
  const initialCameos = Array.from({ length: 12 }, (_, idx) => new Cameo({
    id: 500 + idx,
    name: 'Cameo Actor ' + (idx + 1),
    character: 'Cameo Role ' + (idx + 1),
    isUncredited: idx === 0
  }));
  function Harness() {
    const [items, setItems] = useState(initialCameos);
    const [lang, setLang] = useState('it');
    window.setCameoItems = setItems;
    window.setCameoLang = setLang;
    return h(LanguageProvider, { userProfile: { language: lang } },
      h('div', { className: 'p-3' }, h(CameoCarousel, { cameos: items }))
    );
  }
  window.restoreCameoCarouselValidation = () => {
    delete window.setCameoItems;
    delete window.setCameoLang;
  };
  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, null, h(Harness))));
};
window.mountFriendAvatarValidationFixture = async () => {
  await import('/src/index.css');
  const { default: FriendAvatar } = await import('/src/components/friends/FriendAvatar.jsx');
  function Harness() {
    const [photoURL, setPhotoURL] = useState(null);
    window.setAvatarPhoto = setPhotoURL;
    return h('div', { className: 'p-3' }, h(FriendAvatar, { photoURL, name: 'Mario Rossi', seed: 'u_avatar_1' }));
  }
  window.restoreFriendAvatarValidation = () => { delete window.setAvatarPhoto; };
  root.render(h(StrictMode, { key: ++generation }, h(Harness)));
};
window.mountGlareTouchValidationFixture = async ({ emulateTouch }) => {
  await import('/src/index.css');
  const { default: GlareHover } = await import('/src/components/reactbits/GlareHover.jsx');
  const origMatchMedia = window.matchMedia.bind(window);
  const origResizeObserver = window.ResizeObserver;
  const origIntersectionObserver = window.IntersectionObserver;
  const origAdd = EventTarget.prototype.addEventListener;
  const origRemove = EventTarget.prototype.removeEventListener;
  const counters = { roCreated: 0, roDisconnected: 0, ioCreated: 0, ioDisconnected: 0, added: 0, removed: 0 };
  window.__glareCounters = counters;
  if (emulateTouch) {
    window.matchMedia = (query) => {
      if (query.includes('hover: none') || query.includes('pointer: coarse')) {
        return { matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } };
      }
      return origMatchMedia(query);
    };
  }
  window.ResizeObserver = class extends origResizeObserver {
    constructor(cb) { super(cb); counters.roCreated += 1; }
    disconnect() { counters.roDisconnected += 1; return super.disconnect(); }
  };
  window.IntersectionObserver = class extends origIntersectionObserver {
    constructor(cb, opts) { super(cb, opts); counters.ioCreated += 1; }
    disconnect() { counters.ioDisconnected += 1; return super.disconnect(); }
  };
  EventTarget.prototype.addEventListener = function(type, listener, options) {
    if (this instanceof HTMLElement && this.classList.contains('glare-hover')) counters.added += 1;
    return origAdd.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function(type, listener, options) {
    if (this instanceof HTMLElement && this.classList.contains('glare-hover')) counters.removed += 1;
    return origRemove.call(this, type, listener, options);
  };
  function Harness() {
    const [mounted, setMounted] = useState(true);
    window.unmountGlareValidation = () => setMounted(false);
    return mounted ? h(GlareHover, { width: '200px', height: '80px', mode: 'hover' }, h('div', null, 'Card')) : null;
  }
  window.restoreGlareTouchValidation = () => {
    window.matchMedia = origMatchMedia;
    window.ResizeObserver = origResizeObserver;
    window.IntersectionObserver = origIntersectionObserver;
    EventTarget.prototype.addEventListener = origAdd;
    EventTarget.prototype.removeEventListener = origRemove;
    delete window.unmountGlareValidation;
    delete window.__glareCounters;
  };
  root.render(h(Harness));
};
window.mountFriendsFunctionalFixture = async () => {
  await Promise.all([import('/src/index.css'), import('bootstrap-icons/font/bootstrap-icons.css')]);
  const [{ default: Friends }, { default: SearchFriends }, { socialRepository }, { User }, { FriendRequest }, { NetworkProvider }] = await Promise.all([
    import('/src/pages/Friends.jsx'),
    import('/src/pages/SearchFriends.jsx'),
    import('/src/repository/social/SocialRepository.js'),
    import('/src/models/User.js'),
    import('/src/models/FriendRequest.js'),
    import('/src/contexts/NetworkContext.jsx')
  ]);
  if (!window.__origFriendsFuncRepo) {
    window.__origFriendsFuncRepo = {
      getFriendsProfiles: socialRepository.getFriendsProfiles,
      getIncomingFriendRequests: socialRepository.getIncomingFriendRequests,
      getOutgoingFriendRequests: socialRepository.getOutgoingFriendRequests,
      sendFriendRequest: socialRepository.sendFriendRequest,
      acceptFriendRequest: socialRepository.acceptFriendRequest,
      rejectFriendRequest: socialRepository.rejectFriendRequest,
      removeFriend: socialRepository.removeFriend,
      searchUsersByUsername: socialRepository.searchUsersByUsername
    };
  }
  const state = {
    acceptCalls: 0,
    rejectCalls: 0,
    removeCalls: 0,
    syncCalls: 0,
    searchShouldFail: false,
    slowAccept: false,
    resolveSlowAccept: null,
    friendsByUid: {
      u_a: [
        new User({ uid: 'fr_1', username: 'giuggiolidaniel', email: 'daniel@cameos.app' }),
        new User({ uid: 'fr_email_only', username: '', email: 'solo.email@cameos.app' }),
        new User({ uid: 'fr_long', username: 'AlessandroVerissimoSuperLungo', email: 'alessandro.longusername@verylongunbreakabledomain.example.com' }),
        new User({ uid: 'fr_4', username: 'Elena Cinema', email: 'elena@cameos.app' })
      ],
      u_b: [
        new User({ uid: 'fr_b1', username: 'NuovoAccountAmico', email: 'nuovo@cameos.app' })
      ]
    },
    incomingByUid: {
      u_a: [
        new FriendRequest({ id: 'inc_1', fromUid: 'u_inc_1', toUid: 'u_a', fromUsername: 'ChiaraInvitoLungo', createdAt: '2026-04-10T10:00:00.000Z' }),
        new FriendRequest({ id: 'inc_2', fromUid: 'u_inc_2', toUid: 'u_a', fromUsername: 'LucaRifiuta', createdAt: '2026-04-11T10:00:00.000Z' })
      ],
      u_b: []
    },
    outgoingByUid: {
      u_a: [
        new FriendRequest({ id: 'out_1', fromUid: 'u_a', toUid: 'u_out_1', toUsername: 'MatteoInviato', createdAt: '2026-04-12T10:00:00.000Z' }),
        new FriendRequest({ id: 'out_2', fromUid: 'u_a', toUid: 'u_out_2', toUsername: 'SaraRicerca', createdAt: '2026-04-13T10:00:00.000Z' })
      ],
      u_b: []
    }
  };
  window.__friendsFuncState = state;
  socialRepository.getFriendsProfiles = async (uid) => [...(state.friendsByUid[uid] || [])];
  socialRepository.getIncomingFriendRequests = async (uid) => [...(state.incomingByUid[uid] || [])];
  socialRepository.getOutgoingFriendRequests = async (uid) => [...(state.outgoingByUid[uid] || [])];
  socialRepository.searchUsersByUsername = async () => {
    if (state.searchShouldFail) throw new Error('Search service down');
    return [
      new User({ uid: 'fr_1', username: 'giuggiolidaniel', email: 'daniel@cameos.app' }),
      new User({ uid: 'u_out_2', username: 'SaraRicerca', email: 'sara@cameos.app' }),
      new User({ uid: 'u_inc_1', username: 'ChiaraInvitoLungo', email: 'chiara@cameos.app' }),
      new User({ uid: 'u_new_1', username: 'NuovoUtente', email: 'nuovo@cameos.app' })
    ];
  };
  socialRepository.sendFriendRequest = async (fromUid, toUid) => new FriendRequest({
    id: fromUid + '_' + toUid, fromUid, toUid, toUsername: 'NuovoUtente', createdAt: '2026-04-14T10:00:00.000Z'
  });
  socialRepository.acceptFriendRequest = (reqId, uid) => {
    state.acceptCalls += 1;
    const finish = () => {
      const req = (state.incomingByUid[uid] || []).find((r) => r.id === reqId);
      state.incomingByUid[uid] = (state.incomingByUid[uid] || []).filter((r) => r.id !== reqId);
      const sender = new User({ uid: req?.fromUid || 'u_inc_1', username: req?.fromUsername || 'ChiaraInvitoLungo' });
      state.friendsByUid[uid] = [...(state.friendsByUid[uid] || []), sender];
      return { senderProfile: sender, recipientFriends: state.friendsByUid[uid].map((f) => f.uid) };
    };
    if (state.slowAccept) {
      return new Promise((resolve) => { state.resolveSlowAccept = () => resolve(finish()); });
    }
    return Promise.resolve(finish());
  };
  socialRepository.rejectFriendRequest = async (reqId, uid) => {
    state.rejectCalls += 1;
    state.incomingByUid[uid] = (state.incomingByUid[uid] || []).filter((r) => r.id !== reqId);
    state.outgoingByUid[uid] = (state.outgoingByUid[uid] || []).filter((r) => r.id !== reqId);
    return true;
  };
  socialRepository.removeFriend = async (uid, friendUid) => {
    state.removeCalls += 1;
    state.friendsByUid[uid] = (state.friendsByUid[uid] || []).filter((f) => f.uid !== friendUid);
    return state.friendsByUid[uid].map((f) => f.uid);
  };
  function Harness() {
    const [activeUid, setActiveUid] = useState('u_a');
    window.switchFriendsAccount = setActiveUid;
    const mockUser = new User({ uid: activeUid, username: activeUid === 'u_a' ? 'Lorenzo' : 'AltroUtente' });
    return h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(AuthContext.Provider, { value: { user: mockUser, userProfile: mockUser, loading: false, logout: async () => {}, syncProfileFriends: () => { state.syncCalls += 1; } } },
          h(DeviceProvider, null,
            h('div', { className: 'd-flex flex-column min-vh-100' },
              h('nav', { className: 'navbar navbar-top-bar sticky-top', style: { height: '56px' } }),
              h(Routes, null,
                h(Route, { path: '/Cameos/friends', element: h(Friends) },
                  h(Route, { path: 'search', element: h(SearchFriends) }))
              )
            )
          )
        )
      )
    );
  }
  window.restoreFriendsFunctionalFixture = () => {
    window.setCameosOffline(null);
    if (window.__origFriendsFuncRepo) {
      Object.assign(socialRepository, window.__origFriendsFuncRepo);
      delete window.__origFriendsFuncRepo;
    }
    delete window.__friendsFuncState;
    delete window.switchFriendsAccount;
  };
  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: ['/Cameos/friends'] }, h(Harness))));
};
window.mountReviewStarFixture = async () => {
  const [{ default: ReviewSection }, { Review }, { NetworkProvider }, viewModels] = await Promise.all([
    import('/src/components/media/ReviewSection.jsx'),
    import('/src/models/Review.js'),
    import('/src/contexts/NetworkContext.jsx'),
    import('/src/viewmodel/useViewModel.js')
  ]);
  const media = new Movie({
    id: 555,
    title: 'Star Fixture Movie',
    reviews: [
      new Review({ id: 'r_star_1', uid: 'other', username: 'Alex', targetKey: 'movie:555', mediaType: 'movie', mediaId: 555, rating: 4.5, text: 'Test card text' }),
      new Review({ id: 'r_own_1', uid: 'u_star_test', username: 'Tester', targetKey: 'movie:555', mediaType: 'movie', mediaId: 555, rating: 4, text: 'Mia recensione' })
    ]
  });
  viewModels.resetSharedViewModels();
  const mockUser = { uid: 'u_star_test', displayName: 'Tester', username: 'Tester' };
  window.restoreReviewStarFixture = () => {
    viewModels.resetSharedViewModels();
  };
  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: ['/'] },
    h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(AuthContext.Provider, { value: { user: mockUser, userProfile: mockUser, loading: false } },
          h(DeviceProvider, null, h(ReviewSection, { media, onRefresh: async () => {}, title: 'Test Recensioni' }))))))));
};
window.mountSeriesReviewFixture = async () => {
  const [{ default: ReviewSection }, { Series }, { Review }, { NetworkProvider }, { reviewRepository }, viewModels] = await Promise.all([
    import('/src/components/media/ReviewSection.jsx'),
    import('/src/models/Series.js'),
    import('/src/models/Review.js'),
    import('/src/contexts/NetworkContext.jsx'),
    import('/src/repository/reviews/ReviewRepository.js'),
    import('/src/viewmodel/useViewModel.js')
  ]);
  viewModels.resetSharedViewModels();
  const originalSave = reviewRepository.saveReview;
  const originalRemove = reviewRepository.removeReview;
  window.seriesReviewActions = { saved: [], removed: [] };
  reviewRepository.saveReview = async (uid, input) => {
    window.seriesReviewActions.saved.push({ uid, ...input });
    return { review: new Review({ id: 'r_saved', uid, ...input }), stats: null, userReviews: [] };
  };
  reviewRepository.removeReview = async (uid, reviewId) => {
    window.seriesReviewActions.removed.push({ uid, reviewId });
    return { stats: null, userReviews: [] };
  };
  const series = new Series({
    id: 888,
    name: 'Series Review Fixture',
    numberOfSeasons: 2,
    seasons: [
      { season_number: 1, episode_count: 3 },
      { season_number: 2, episode_count: 2 }
    ],
    reviews: [
      new Review({ ...buildMediaReference('tv', 888), id: 'r_other_tv', uid: 'other', username: 'Alex', rating: 3.5, text: 'Altra serie' }),
      new Review({ ...buildMediaReference('season', 888, 1), id: 'r_own_s1', uid: 'u_tv_test', username: 'Tester', rating: 4, text: 'Mia recensione S1' }),
      new Review({ ...buildMediaReference('episode', 888, 1, 2), id: 'r_own_s1e2', uid: 'u_tv_test', username: 'Tester', rating: 5, text: 'Mio episodio' })
    ]
  });
  const mockUser = { uid: 'u_tv_test', displayName: 'Tester', username: 'Tester' };
  window.restoreSeriesReviewFixture = () => {
    reviewRepository.saveReview = originalSave;
    reviewRepository.removeReview = originalRemove;
    delete window.seriesReviewActions;
    viewModels.resetSharedViewModels();
  };
  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: ['/'] },
    h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(AuthContext.Provider, { value: { user: mockUser, userProfile: mockUser, loading: false } },
          h(DeviceProvider, null, h(ReviewSection, { media: series, mediaTitle: series.name, onRefresh: async () => {}, title: 'Recensioni Serie' }))))))));
};
window.mountMovieDetailEdge = async (mode = 'error', initialEntry = '/movie/777') => {
  const [
    { default: MovieDetail },
    viewModels,
    { reviewRepository },
    { AuthContext },
    { NetworkProvider },
    { MediaStats }
  ] = await Promise.all([
    import('/src/pages/MovieDetail.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/repository/reviews/ReviewRepository.js'),
    import('/src/contexts/AuthContext.jsx'),
    import('/src/contexts/NetworkContext.jsx'),
    import('/src/models/MediaStats.js')
  ]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedMovieViewModel();
  const originalRepo = vm.repository;
  const originalStats = reviewRepository.getMediaStats;
  let currentMode = mode;
  window.movieDetailEdgeStats = { detailCalls: [] };
  window.setMovieDetailMode = (nextMode) => { currentMode = nextMode; };

  const svgBg = (color) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"><rect width="32" height="18" fill="' + color + '"/></svg>');
  const rawSerializedProviders = JSON.parse(JSON.stringify(new Movie({
    id: 777,
    watchProviders: { IT: { flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '' }] } }
  }).watchProviders));

  const buildMovie = (language) => {
    const isEn = String(language || '').startsWith('en');
    return new Movie({
      id: 777,
      title: isEn ? 'Detail Movie EN' : 'Film Dettaglio IT',
      tagline: isEn ? 'Tagline EN' : 'Tagline IT',
      overview: isEn ? 'Full overview in English.' : 'Trama completa in italiano.',
      release_date: '2024-05-10',
      runtime: 135,
      budget: 120_000_000,
      revenue: 0,
      status: 'Released',
      genres: [{ id: 28, name: 'Action' }, { id: 878, name: 'Science Fiction' }],
      backdropUrl: svgBg(isEn ? '#332211' : '#112233'),
      posterUrl: svgBg(isEn ? '#443322' : '#223344'),
      watchProviders: rawSerializedProviders,
      cast: [
        { id: 1, name: 'Attore Principale', character: 'Himself', order: 0, popularity: 90 },
        { id: 2, name: 'Co-star 2', character: 'Role 2', order: 1, popularity: 50 },
        { id: 3, name: 'Co-star 3', character: 'Role 3', order: 2, popularity: 40 },
        { id: 4, name: 'Co-star 4', character: 'Role 4', order: 3, popularity: 35 },
        { id: 5, name: 'Co-star 5', character: 'Role 5', order: 4, popularity: 30 },
        { id: 6, name: 'Co-star 6', character: 'Role 6', order: 5, popularity: 25 },
        { id: 7, name: 'Co-star 7', character: 'Role 7', order: 6, popularity: 20 },
        { id: 8, name: 'Co-star 8', character: 'Role 8', order: 7, popularity: 15 },
        { id: 99, name: 'Star Cameo', character: 'Himself (uncredited)', order: 12, popularity: 28 }
      ],
      crew: [{ id: 20, name: 'Regista Test', job: 'Director', department: 'Directing' }],
      recommendations: {
        page: 1,
        total_pages: 2,
        results: Array.from({ length: 15 }, (_, idx) => ({
          id: 5000 + idx,
          title: isEn ? 'Related Movie ' + (idx + 1) + ' EN' : 'Film Correlato ' + (idx + 1) + ' IT',
          release_date: '2023-04-01',
          vote_average: 7.8,
          genre_ids: [28, 878],
          posterUrl: svgBg('#1f2937')
        }))
      },
      similar: {
        page: 1,
        total_pages: 2,
        results: Array.from({ length: 10 }, (_, idx) => ({
          id: 6000 + idx,
          title: isEn ? 'Similar Movie ' + (idx + 1) + ' EN' : 'Film Simile ' + (idx + 1) + ' IT',
          release_date: '2022-09-10',
          vote_average: 7.4,
          genre_ids: [28],
          posterUrl: svgBg('#1f2937')
        }))
      },
      stats: new MediaStats({ mediaType: 'movie', mediaId: 777, ratingCount: 2, ratingSum: 8 }),
      reviews: []
    });
  };

  vm.repository = {
    getMovieDetails: async (params) => {
      window.movieDetailEdgeStats.detailCalls.push(params);
      if (currentMode === 'error') throw new Error('Network offline');
      if (currentMode === 'not-found') return null;
      return buildMovie(params?.language);
    }
  };
  reviewRepository.getMediaStats = async () => new MediaStats({ mediaType: 'movie', mediaId: 777, ratingCount: 2, ratingSum: 8 });

  function MovieDetailContainer() {
    const { setLanguage } = useTranslation();
    window.switchMovieDetailLanguage = setLanguage;
    return h(Routes, null, h(Route, { path: '/movie/:id', element: h(MovieDetail) }));
  }

  window.restoreMovieDetailEdge = () => {
    vm.repository = originalRepo;
    reviewRepository.getMediaStats = originalStats;
    viewModels.resetSharedViewModels();
  };

  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [initialEntry] },
    h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(AuthContext.Provider, { value: { user: null, userProfile: null, loading: false } },
          h(DeviceProvider, null, h(MovieDetailContainer))))))));
};
window.mountTrailerNetworkEdge = async () => {
  const [{ default: MediaTrailerCard }, { NetworkProvider }] = await Promise.all([
    import('/src/components/media/MediaTrailerCard.jsx'),
    import('/src/contexts/NetworkContext.jsx')
  ]);
  const media = new Movie({
    id: 888,
    title: 'Film Trailer',
    videos: {
      results: [{ key: 'abc12345', site: 'YouTube', type: 'Trailer', official: true, iso_639_1: 'it', name: 'Official Trailer' }]
    }
  });
  root.render(h(StrictMode, { key: ++generation },
    h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(DeviceProvider, null, h(MediaTrailerCard, { media }))))));
};
window.mountSeriesDetailEdge = async (mode = 'error', initialEntry = '/series/888') => {
  const [
    { default: TVSeriesDetail },
    viewModels,
    { reviewRepository },
    { AuthContext },
    { NetworkProvider },
    { Series },
    { Season },
    { Episode },
    { MediaStats },
    { Review }
  ] = await Promise.all([
    import('/src/pages/TVSeriesDetail.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/repository/reviews/ReviewRepository.js'),
    import('/src/contexts/AuthContext.jsx'),
    import('/src/contexts/NetworkContext.jsx'),
    import('/src/models/Series.js'),
    import('/src/models/Season.js'),
    import('/src/models/Episode.js'),
    import('/src/models/MediaStats.js'),
    import('/src/models/Review.js')
  ]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedSeriesViewModel();
  const originalRepo = vm.repository;
  const originalStats = reviewRepository.getMediaStats;
  let currentMode = mode;
  window.seriesDetailEdgeStats = { detailCalls: [], seasonCalls: [], episodeCalls: [] };
  window.setSeriesDetailMode = (nextMode) => { currentMode = nextMode; };

  const svgBg = (color) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"><rect width="32" height="18" fill="' + color + '"/></svg>');
  const buildSeries = (language) => {
    const isEn = String(language || '').startsWith('en');
    return new Series({
      id: 888,
      name: isEn ? 'Detail Series EN' : 'Serie Dettaglio IT',
      tagline: isEn ? 'Series Tagline EN' : 'Tagline Serie IT',
      overview: isEn ? 'Full series plot in English.' : 'Trama serie in italiano.',
      first_air_date: '2022-03-15',
      last_air_date: '2025-06-20',
      status: 'Returning Series',
      vote_average: 8.6,
      vote_count: 120,
      numberOfSeasons: 3,
      numberOfEpisodes: 25,
      genres: [{ id: 18, name: 'Drama' }, { id: 10765, name: 'Sci-Fi & Fantasy' }],
      backdropUrl: svgBg(isEn ? '#332211' : '#112233'),
      posterUrl: svgBg(isEn ? '#443322' : '#223344'),
      aggregate_credits: {
        cast: [
          { id: 1, name: 'Regular Lead', total_episode_count: 50, popularity: 95, roles: [{ character: 'Hero' }] },
          { id: 77, name: 'Guest Star', total_episode_count: 1, popularity: 30, roles: [{ character: 'Himself (uncredited)' }] }
        ]
      },
      created_by: [{ id: 5, name: 'Creator Test' }],
      recommendations: {
        page: 1,
        total_pages: 2,
        results: Array.from({ length: 15 }, (_, idx) => ({
          id: 8000 + idx,
          name: isEn ? 'Related Series ' + (idx + 1) + ' EN' : 'Serie Correlata ' + (idx + 1) + ' IT',
          first_air_date: '2023-02-01',
          vote_average: 8.1,
          genre_ids: [18, 10765],
          posterUrl: svgBg('#1f2937')
        }))
      },
      similar: {
        page: 1,
        total_pages: 2,
        results: Array.from({ length: 10 }, (_, idx) => ({
          id: 9000 + idx,
          name: isEn ? 'Similar Series ' + (idx + 1) + ' EN' : 'Serie Simile ' + (idx + 1) + ' IT',
          first_air_date: '2021-11-12',
          vote_average: 7.7,
          genre_ids: [18],
          posterUrl: svgBg('#1f2937')
        }))
      },
      stats: new MediaStats({ ...buildMediaReference('tv', 888) }),
      reviews: [
        new Review({ ...buildMediaReference('tv', 888), id: 'r_tv', uid: 'u1', username: 'Alice', rating: 4.5, text: 'Series review', createdAt: '2026-01-03T10:00:00.000Z' }),
        new Review({ ...buildMediaReference('season', 888, 1), id: 'r_s1', uid: 'u2', username: 'Bob', rating: 4, text: 'Season review', createdAt: '2026-01-02T10:00:00.000Z' }),
        new Review({ ...buildMediaReference('episode', 888, 1, 2), id: 'r_e1', uid: 'u3', username: 'Carol', rating: 5, text: 'Episode review', createdAt: '2026-01-01T10:00:00.000Z' })
      ]
    });
  };

  vm.repository = {
    getSeriesDetails: async (params) => {
      window.seriesDetailEdgeStats.detailCalls.push(params);
      if (currentMode === 'error') throw new Error('Series network offline');
      if (currentMode === 'not-found') return null;
      return buildSeries(params?.language);
    },
    getSeasonDetails: async (params) => {
      window.seriesDetailEdgeStats.seasonCalls.push(params);
      const isEn = String(params?.language || '').startsWith('en');
      const seasonNum = Number(params.seasonNumber);
      const isMultiEpisodeSeason = seasonNum >= 2;
      if (isMultiEpisodeSeason) {
        await new Promise((resolve) => setTimeout(resolve, 140));
      }
      return new Season({
        seriesId: params.seriesId,
        seasonNumber: params.seasonNumber,
        videos: seasonNum === 2
          ? { results: [{ key: 's2trailer', site: 'YouTube', type: 'Trailer', official: true, iso_639_1: 'it', name: 'Season 2 Trailer' }] }
          : {},
        episodes: isMultiEpisodeSeason
          ? Array.from({ length: 12 }, (_, idx) => ({
              id: seasonNum * 100 + idx + 1,
              episodeNumber: idx + 1,
              name: isEn ? 'Episode S' + seasonNum + '-' + (idx + 1) + ' EN' : 'Episodio S' + seasonNum + '-' + (idx + 1) + ' IT',
              overview: isEn ? 'Plot S' + seasonNum + ' EN' : 'Trama S' + seasonNum + ' IT',
              airDate: '2024-01-01',
              voteAverage: 8.5,
              runtime: 48
            }))
          : [
              { id: 101, episodeNumber: 1, name: isEn ? 'Pilot EN' : 'Pilota IT', overview: isEn ? 'Pilot plot EN' : 'Trama pilota IT' }
            ]
      });
    },
    getEpisodeDetails: async (params) => {
      window.seriesDetailEdgeStats.episodeCalls.push(params);
      const isEn = String(params?.language || '').startsWith('en');
      return new Episode({
        ...params,
        id: 101,
        name: isEn ? 'Enriched Pilot EN' : 'Pilota Arricchito IT',
        overview: isEn ? 'Enriched plot EN' : 'Trama arricchita IT',
        airDate: '2022-03-15',
        voteAverage: 8.7,
        runtime: 52
      });
    }
  };
  reviewRepository.getMediaStats = async () => new MediaStats({ mediaType: 'tv', mediaId: 888 });

  function SeriesDetailContainer() {
    const { setLanguage } = useTranslation();
    window.switchSeriesDetailLanguage = setLanguage;
    return h(Routes, null,
      h(Route, { path: '/series/:id', element: h(TVSeriesDetail) }),
      h(Route, { path: '/series/:id/season/:seasonNumber', element: h(TVSeriesDetail) })
    );
  }

  window.restoreSeriesDetailEdge = () => {
    vm.repository = originalRepo;
    reviewRepository.getMediaStats = originalStats;
    viewModels.resetSharedViewModels();
  };

  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [initialEntry] },
    h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(AuthContext.Provider, { value: { user: null, userProfile: null, loading: false } },
          h(DeviceProvider, null, h(SeriesDetailContainer))))))));
};
window.mountEpisodeDetailEdge = async (mode = 'error', initialEntry = '/series/888/season/3/episode/16') => {
  const [
    { default: TVSeriesEpisodeDetail },
    viewModels,
    { reviewRepository },
    { AuthContext },
    { NetworkProvider },
    { Episode },
    { MediaStats }
  ] = await Promise.all([
    import('/src/pages/TVSeriesEpisodeDetail.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/repository/reviews/ReviewRepository.js'),
    import('/src/contexts/AuthContext.jsx'),
    import('/src/contexts/NetworkContext.jsx'),
    import('/src/models/Episode.js'),
    import('/src/models/MediaStats.js')
  ]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedSeriesViewModel();
  const originalRepo = vm.repository;
  const originalStats = reviewRepository.getMediaStats;
  let currentMode = mode;
  window.episodeDetailEdgeStats = { episodeCalls: [] };
  window.setEpisodeDetailMode = (nextMode) => { currentMode = nextMode; };

  const svgStill = (color) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"><rect width="32" height="18" fill="' + color + '"/></svg>');
  const buildEpisode = (params) => {
    const isEn = String(params?.language || '').startsWith('en');
    return new Episode({
      id: 901,
      seriesId: params.seriesId,
      seasonNumber: params.seasonNumber,
      episodeNumber: params.episodeNumber,
      name: isEn ? 'Episode Detail EN' : 'Episodio Dettaglio IT',
      overview: isEn ? 'Complete episode plot in English.' : 'Trama completa episodio in italiano.',
      airDate: '2010-03-01',
      runtime: 75,
      voteAverage: 8.8,
      voteCount: 42,
      stillUrl: svgStill(isEn ? '#332211' : '#112233'),
      cast: [{ id: 1, name: 'Regular Actor', character: 'Sheldon' }],
      crew: [
        { id: 10, name: 'Director Ep', job: 'Director', department: 'Directing' },
        { id: 20, name: 'Writer Ep', job: 'Teleplay', department: 'Writing' }
      ],
      guest_stars: [{ id: 7624, name: 'Stan Lee', character: 'Himself (uncredited)', popularity: 15 }]
    });
  };

  vm.repository = {
    getEpisodeDetails: async (params) => {
      window.episodeDetailEdgeStats.episodeCalls.push(params);
      if (currentMode === 'error') throw new Error('Episode network offline');
      if (currentMode === 'not-found') return null;
      return buildEpisode(params);
    }
  };
  reviewRepository.getMediaStats = async () => new MediaStats({ mediaType: 'episode', mediaId: 901, seasonNumber: 1, episodeNumber: 1 });

  function EpisodeDetailContainer() {
    const { setLanguage } = useTranslation();
    window.switchEpisodeDetailLanguage = setLanguage;
    return h(Routes, null,
      h(Route, { path: '/series/:id/season/:seasonNumber/episode/:episodeNumber', element: h(TVSeriesEpisodeDetail) })
    );
  }

  window.restoreEpisodeDetailEdge = () => {
    vm.repository = originalRepo;
    reviewRepository.getMediaStats = originalStats;
    viewModels.resetSharedViewModels();
  };

  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [initialEntry] },
    h(NetworkProvider, null,
      h(LanguageProvider, { userProfile: { language: 'it' } },
        h(AuthContext.Provider, { value: { user: null, userProfile: null, loading: false } },
          h(DeviceProvider, null, h(EpisodeDetailContainer))))))));
};
window.mountPersonDetailEdge = async (mode = 'error', initialEntry = '/person/7624') => {
  const [
    { default: PersonDetail },
    viewModels,
    { Person }
  ] = await Promise.all([
    import('/src/pages/PersonDetail.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/models/Person.js')
  ]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedPersonViewModel();
  const originalRepo = vm.repository;
  const originalConsoleError = console.error;
  let currentMode = mode;
  window.personDetailEdgeStats = { calls: [], consoleErrors: [] };
  window.setPersonDetailMode = (nextMode) => { currentMode = nextMode; };
  console.error = (...args) => {
    window.personDetailEdgeStats.consoleErrors.push(args.map(String).join(' '));
    originalConsoleError.apply(console, args);
  };

  const buildPersonResult = (params) => {
    const isEn = String(params.language || '').startsWith('en');
    return new Person({
      id: Number(params.personId),
      name: 'Stan Producer',
      known_for_department: 'Production',
      popularity: 18.4,
      birthday: '1950-05-10',
      place_of_birth: 'New York, USA',
      also_known_as: ['Stan P.', 'Stan P.', 'The Producer'],
      biography: isEn
        ? 'English biography exceeding one hundred and twenty characters so that the expandable read-more toggle renders and stays open across language switches.'
        : 'Biografia italiana piu lunga di centoventi caratteri per verificare apertura espansione e persistenza al cambio lingua senza unmount.',
      profileUrl: 'https://image.tmdb.org/t/p/w185/person7624.jpg',
      movie_credits: {
        cast: [
          { id: 101, title: isEn ? 'Lead Movie EN' : 'Film Protagonista IT', character: 'Hero', order: 0, popularity: 30, release_date: '2020-01-01', vote_average: 8.1, posterUrl: 'https://invalid.local/never-blocks-1.jpg' },
          { id: 202, title: isEn ? 'Cameo Movie EN' : 'Film Cameo IT', character: 'Himself (uncredited)', order: 12, popularity: 40, release_date: '2019-01-01', vote_average: 7.9, posterUrl: 'https://invalid.local/never-blocks-2.jpg' }
        ],
        crew: [
          { id: 303, title: isEn ? 'Directed Movie EN' : 'Film Diretto IT', job: 'Director', department: 'Directing', popularity: 25, release_date: '2021-01-01', vote_average: 8.5, posterUrl: 'https://invalid.local/never-blocks-3.jpg' }
        ]
      },
      tv_credits: { cast: [], crew: [] }
    });
  };

  // Preload portrait immediately without network flakiness while keeping career posters untouched
  const NativeImage = window.Image;
  window.Image = class extends NativeImage {
    set src(value) {
      if (String(value).includes('person7624.jpg')) {
        queueMicrotask(() => this.onload?.());
        return;
      }
      super.src = value;
    }
    decode() { return Promise.resolve(); }
  };

  vm.repository = {
    getPersonProfile: async (params) => {
      window.personDetailEdgeStats.calls.push(params);
      if (currentMode === 'error') throw new Error('Person network offline');
      if (currentMode === 'not-found') return null;
      return buildPersonResult(params);
    }
  };

  function PersonDetailContainer() {
    const { setLanguage } = useTranslation();
    window.switchPersonDetailLanguage = setLanguage;
    return h(Routes, null,
      h(Route, { path: '/person/:id', element: h(PersonDetail) }),
      h(Route, { path: '/actor/:id', element: h(PersonDetail) })
    );
  }

  window.restorePersonDetailEdge = () => {
    vm.repository = originalRepo;
    window.Image = NativeImage;
    console.error = originalConsoleError;
    viewModels.resetSharedViewModels();
  };

  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [initialEntry] },
    h(LanguageProvider, { userProfile: { language: 'it' } },
      h(DeviceProvider, null, h(PersonDetailContainer))))));
};
window.mountSeriesDetail = async () => {
  const [{default:TVSeriesDetail},viewModels,{AuthContext},{Series},{Season}] = await Promise.all([
    import('/src/pages/TVSeriesDetail.jsx'),import('/src/viewmodel/useViewModel.js'),
    import('/src/contexts/AuthContext.jsx'),
    import('/src/models/Series.js'),import('/src/models/Season.js')]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedSeriesViewModel();
  const originalRepository = vm.repository;
  vm.repository = {
    getSeriesDetails:async () => new Series({id:987654321,name:'Serie di prova',numberOfSeasons:2,cast:[{id:1,name:'Attore'}]}),
    getSeasonDetails:async ({seriesId,seasonNumber}) => {
      await new Promise(resolve => setTimeout(resolve,100));
      return new Season({seriesId,seasonNumber,episodes:[{id:seasonNumber,episodeNumber:1,name:'Stagione '+seasonNumber,
        overview:'Episodio di prova',airDate:'2026-01-01',voteAverage:8}]});
    }
  };
  window.restoreDetailRepositories = () => {
    vm.repository = originalRepository;
    viewModels.resetSharedViewModels();
  };
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,{initialEntries:['/series/987654321']},
    h(AuthContext.Provider,{value:{user:null,userProfile:null}},h(DeviceProvider,null,
      h(Routes,null,h(Route,{path:'/series/:id',element:h(TVSeriesDetail)})))))));
};
window.mountAppDetail = async () => {
  const [{default:App},viewModels,{AuthContext},{Series},{Season},{Episode}] = await Promise.all([
    import('/src/App.jsx'),import('/src/viewmodel/useViewModel.js'),
    import('/src/contexts/AuthContext.jsx'),
    import('/src/models/Series.js'),import('/src/models/Season.js'),import('/src/models/Episode.js')]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedSeriesViewModel();
  const originalRepository = vm.repository;
  window.episodeRequested = false;
  window.failSeason = false;
  window.emptySeason = false;
  vm.repository = {
    getSeriesDetails:async ({seriesId}) => new Series({id:seriesId,name:'Serie '+seriesId,numberOfSeasons:2}),
    getSeasonDetails:async ({seriesId,seasonNumber}) => {
      await new Promise(resolve => setTimeout(resolve,100));
      if (window.failSeason) throw new Error('Season unavailable');
      return new Season({seriesId,seasonNumber,episodes:window.emptySeason ? [] : [{
        id:Number(seriesId)+Number(seasonNumber),episodeNumber:1,name:'Stagione '+seasonNumber,overview:'Trama di prova'}]});
    },
    getEpisodeDetails:async params => {
      window.episodeRequested = true;
      await new Promise(resolve => { window.finishEpisode = resolve; });
      return new Episode({...params,id:1,name:'Dettagli episodio',airDate:'2026-01-01',voteAverage:8,runtime:45});
    }
  };
  window.restoreAppDetailRepositories = () => {
    vm.repository = originalRepository;
    viewModels.resetSharedViewModels();
  };
  function AppFixture() {
    window.navigateAppDetail = useNavigate();
    return h(App);
  }
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,{initialEntries:['/Cameos/series/987654321']},
    h(AuthContext.Provider,{value:{user:null,userProfile:null,loading:false}},
      h(DeviceProvider,null,h(AppFixture))))));
};
window.mountHome = async (kind, fail = false, blockedCategory = kind === 'movie' ? 'war' : 'soap') => {
  const [{default:Home},viewModels,{AuthContext},{Series}] = await Promise.all([
    kind === 'movie' ? import('/src/pages/Movies.jsx') : import('/src/pages/TVSeries.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/contexts/AuthContext.jsx'),import('/src/models/Series.js')]);
  await import('/src/index.css');
  document.body.classList.add('background-color');
  viewModels.resetSharedViewModels();
  const vm = kind === 'movie' ? viewModels.getSharedMovieViewModel() : viewModels.getSharedSeriesViewModel();
  const trendingGate = new Promise(resolve => { window.finishHomeTrending = resolve; });
  const categoryGate = new Promise(resolve => { window.finishHomeCategory = resolve; });
  const fillGate = new Promise(resolve => { window.finishHomeFill = resolve; });
  window.homeStats = {fillCalls:0,initialCalls:0};
  const media = id => kind === 'movie'
    ? new Movie({id,title:'Home Film '+id,release_date:'2099-01-01',status:'Planned'})
    : new Series({id,name:'Home Serie '+id,first_air_date:'2099-01-01'});
  const category = async (key,{page}) => {
    if (key === blockedCategory) {
      await categoryGate;
      if (fail) throw new Error('Category fixture unavailable');
    }
    return {results:Array.from({length:12},(_,index)=>media(page*100+index)),page,total_pages:20};
  };
  const upcoming = async ({page}) => {
    if (page > 1) {
      window.homeStats.fillCalls++;
      await fillGate;
      await new Promise(resolve => setTimeout(resolve,40));
    } else window.homeStats.initialCalls++;
    return {results:[media(page)],page,total_pages:30};
  };
  const trending = async () => {
    await trendingGate;
    return {results:[1,2,3].map(id=>kind === 'movie'
      ? new Movie({id,title:'Home Film '+id,release_date:'2020-01-01'})
      : new Series({id,name:'Home Serie '+id,first_air_date:'2020-01-01'}))};
  };
  vm.repository = kind === 'movie'
    ? {getMoviesByCategory:category,getUpcomingMovies:upcoming,getTrendingMovies:trending}
    : {getSeriesByCategory:category,getUpcomingSeries:upcoming,getTrendingSeries:trending};
  window.restoreHome = () => {
    document.body.classList.remove('background-color');
    viewModels.resetSharedViewModels();
  };
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,
    h(AuthContext.Provider,{value:{user:null,userProfile:null}},h(DeviceProvider,null,h(Home))))));
};
window.mountCategory = async kind => {
  const [{default:Category},viewModels,{Series}] = await Promise.all([
    kind === 'movie' ? import('/src/pages/MovieCategory.jsx') : import('/src/pages/TVSeriesCategory.jsx'),
    import('/src/viewmodel/useViewModel.js'),import('/src/models/Series.js')]);
  viewModels.resetSharedViewModels();
  const vm = kind === 'movie' ? viewModels.getSharedMovieViewModel() : viewModels.getSharedSeriesViewModel();
  let failing = true;
  window.recoverCategory = () => { failing = false; };
  vm.repository = {[kind === 'movie' ? 'getMoviesByCategory' : 'getSeriesByCategory']:async () => {
    if (failing) throw new Error('Category unavailable');
    return {page:1,total_pages:1,results:[kind === 'movie' ? new Movie({id:1,title:'Recovered'}) : new Series({id:1,name:'Recovered'})]};
  }};
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,{initialEntries:[kind === 'movie' ? '/category/action' : '/category/crime']},
    h(Routes,null,h(Route,{path:'/category/:category',element:h(Category)})))));
};
window.mountMovieCategoryEdge = async (mode = 'error-initial', initialEntry = '/movies/category/action') => {
  const [{ default: MovieCategory }, viewModels] = await Promise.all([
    import('/src/pages/MovieCategory.jsx'),
    import('/src/viewmodel/useViewModel.js')
  ]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedMovieViewModel();
  const originalRepo = vm.repository;
  let currentMode = mode;
  window.movieCategoryEdgeStats = { calls: [] };
  window.setMovieCategoryMode = (nextMode) => { currentMode = nextMode; };

  vm.repository = {
    getMoviesByCategory: async (categoryKey, params) => {
      window.movieCategoryEdgeStats.calls.push({ categoryKey, ...params });
      const page = params?.page || 1;
      if (currentMode === 'error-initial' && page === 1) {
        throw new Error('Initial category failure');
      }
      if (currentMode === 'empty-page1' && page === 1) {
        return { page: 1, total_pages: 2, results: [] };
      }
      if (currentMode === 'error-page3' && page === 3) {
        throw new Error('Append page 3 failure');
      }
      const isEn = String(params?.language || '').startsWith('en');
      return {
        page,
        total_pages: 3,
        results: [
          new Movie({
            id: page * 100 + 1,
            title: isEn ? 'Movie ' + page + ' EN' : 'Film ' + page + ' IT',
            release_date: '2024-01-01',
            vote_average: 7.5
          })
        ]
      };
    }
  };

  function MovieCategoryContainer() {
    const { setLanguage } = useTranslation();
    window.switchMovieCategoryLanguage = setLanguage;
    return h(Routes, null, h(Route, { path: '/movies/category/:category', element: h(MovieCategory) }));
  }

  window.restoreMovieCategoryEdge = () => {
    vm.repository = originalRepo;
    viewModels.resetSharedViewModels();
  };

  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [initialEntry] },
    h(LanguageProvider, { userProfile: { language: 'it' } }, h(MovieCategoryContainer)))));
};
window.mountSeriesCategoryEdge = async (mode = 'error-initial', initialEntry = '/series/category/drama') => {
  const [{ default: TVSeriesCategory }, viewModels, { Series }] = await Promise.all([
    import('/src/pages/TVSeriesCategory.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/models/Series.js')
  ]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedSeriesViewModel();
  const originalRepo = vm.repository;
  let currentMode = mode;
  window.seriesCategoryEdgeStats = { calls: [] };
  window.setSeriesCategoryMode = (nextMode) => { currentMode = nextMode; };

  vm.repository = {
    getSeriesByCategory: async (categoryKey, params) => {
      window.seriesCategoryEdgeStats.calls.push({ categoryKey, ...params });
      const page = params?.page || 1;
      if (currentMode === 'error-initial' && page === 1) {
        throw new Error('Initial series category failure');
      }
      if (currentMode === 'empty-page1' && page === 1) {
        return { page: 1, total_pages: 2, results: [] };
      }
      if (currentMode === 'error-page3' && page === 3) {
        throw new Error('Append series page 3 failure');
      }
      const isEn = String(params?.language || '').startsWith('en');
      return {
        page,
        total_pages: 3,
        results: [
          new Series({
            id: page * 100 + 1,
            name: isEn ? 'Series ' + page + ' EN' : 'Serie ' + page + ' IT',
            first_air_date: '2024-01-01',
            vote_average: 8.2
          })
        ]
      };
    }
  };

  function SeriesCategoryContainer() {
    const { setLanguage } = useTranslation();
    window.switchSeriesCategoryLanguage = setLanguage;
    return h(Routes, null, h(Route, { path: '/series/category/:category', element: h(TVSeriesCategory) }));
  }

  window.restoreSeriesCategoryEdge = () => {
    vm.repository = originalRepo;
    viewModels.resetSharedViewModels();
  };

  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [initialEntry] },
    h(LanguageProvider, { userProfile: { language: 'it' } }, h(SeriesCategoryContainer)))));
};
window.mountSearchEdge = async (mode = 'ok', initialEntry = '/Cameos/search?q=dram&filter=all') => {
  const [{ default: Search }, viewModels, { Movie }, { Series }] = await Promise.all([
    import('/src/pages/Search.jsx'),
    import('/src/viewmodel/useViewModel.js'),
    import('/src/models/Movie.js'),
    import('/src/models/Series.js')
  ]);
  viewModels.resetSharedViewModels();
  const vm = viewModels.getSharedSearchViewModel();
  const originalMovieRepo = vm.movieRepository;
  const originalSeriesRepo = vm.seriesRepository;
  const originalPersonRepo = vm.personRepository;
  let currentMode = mode;
  window.searchEdgeStats = { calls: [], consoleErrors: [] };
  window.setSearchEdgeMode = (nextMode) => { currentMode = nextMode; };
  const originalConsoleError = console.error;
  console.error = (...args) => {
    window.searchEdgeStats.consoleErrors.push(args.map(String).join(' '));
    originalConsoleError(...args);
  };

  const movieRepo = {
    searchMovies: async (params = {}) => {
      window.searchEdgeStats.calls.push({ kind: 'media', type: 'movie', ...params });
      if (currentMode === 'title-error') throw new Error('Movie search unavailable');
      const page = params.page || 1;
      const isEn = String(params.language || '').startsWith('en');
      return {
        page,
        total_pages: 2,
        results: Array.from({ length: 12 }, (_, idx) => new Movie({
          id: page * 100 + idx + 1,
          title: isEn ? 'Movie P' + page + '-' + (idx + 1) + ' EN' : 'Film P' + page + '-' + (idx + 1) + ' IT',
          release_date: '2024-01-01',
          vote_average: 8.1
        }))
      };
    }
  };
  const seriesRepo = {
    searchSeries: async (params = {}) => {
      window.searchEdgeStats.calls.push({ kind: 'media', type: 'tv', ...params });
      if (currentMode === 'empty-has-more') {
        const page = params.page || 1;
        return page === 1
          ? { page: 1, total_pages: 2, results: [] }
          : {
            page: 2,
            total_pages: 2,
            results: [new Series({ id: 901, name: 'Serie Pagina 2', first_air_date: '2024-01-01', vote_average: 8.0 })]
          };
      }
      return { page: params.page || 1, total_pages: 1, results: [] };
    }
  };
  vm.movieRepository = movieRepo;
  vm.seriesRepository = seriesRepo;
  vm.personRepository = {
    searchPeople: async (params = {}) => {
      window.searchEdgeStats.calls.push({ kind: 'people', ...params });
      const page = params.page || 1;
      return {
        page,
        total_pages: 2,
        results: Array.from({ length: 12 }, (_, idx) => ({
          id: page * 100 + idx + 1,
          name: 'Actor P' + page + '-' + (idx + 1),
          knownForDepartment: 'Acting'
        }))
      };
    }
  };
  window.searchEdgeVm = vm;

  function SearchEdgeContainer() {
    const { setLanguage } = useTranslation();
    const navigate = useNavigate();
    window.switchSearchEdgeLanguage = setLanguage;
    window.navigateSearchEdge = navigate;
    return h(Routes, null,
      h(Route, { path: '/Cameos/search', element: h(Search) }),
      h(Route, { path: '/Cameos/movie/:id', element: h('div', { id: 'search-edge-detail' }, 'Detail') }));
  }

  window.restoreSearchEdge = () => {
    console.error = originalConsoleError;
    vm.movieRepository = originalMovieRepo;
    vm.seriesRepository = originalSeriesRepo;
    vm.personRepository = originalPersonRepo;
    viewModels.resetSharedViewModels();
  };

  root.render(h(StrictMode, { key: ++generation }, h(MemoryRouter, { initialEntries: [initialEntry] },
    h(LanguageProvider, { userProfile: { language: 'it' } }, h(SearchEdgeContainer)))));
};
window.mountTranslatedCards = async () => {
  const {Series} = await import('/src/models/Series.js');
  const localizedMovies = {
    it: new Movie({id:1,title:'Film italiano'}),
    en: new Movie({id:1,title:'English film'})
  };
  const localizedSeries = {
    it: new Series({id:2,name:'Serie italiana'}),
    en: new Series({id:2,name:'English series'})
  };
  function Cards() {
    const {langKey,setLanguage} = useTranslation();
    window.changeCardLanguage = setLanguage;
    const movie = localizedMovies[langKey] || localizedMovies.it;
    const series = localizedSeries[langKey] || localizedSeries.it;
    return h('div',null,h(MediaCarousel,{title:'Film',items:[movie]}),
      h(MediaCarousel,{title:'Series',items:[series],type:'tv'}));
  }
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,
    h(LanguageProvider,{userProfile:{language:'it'}},h(Cards)))));
};
window.mountFilmography = () => {
  const credits = Array.from({length:30},(_,index) => ({id:index+1,title:'Credit '+(index+1),mediaType:'movie'}));
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,h(PersonFilmography,{credits}))));
};
window.mountSingleRowFilmography = () => {
  const acting = [
    { id: 99, name: 'Smallville', mediaType: 'tv', firstAirDate: '2001-10-16', episodeCount: 217, character: 'Clark Kent' }
  ];
  const credits = [
    { id: 1, name: 'Smallville', mediaType: 'tv', firstAirDate: '2001-10-16', episodeCount: 7, creditRoleKeys: ['detail.directing'] },
    {
      id: 2,
      name: 'Breaking Bad',
      mediaType: 'tv',
      firstAirDate: '2008-01-20',
      creditRoleKeys: ['detail.directing', 'detail.writing'],
      creditRoleCounts: { 'detail.directing': 5, 'detail.writing': 13 }
    },
    ...Array.from({ length: 4 }, (_, index) => ({
      id: index + 3,
      title: 'Directed ' + (index + 3),
      mediaType: 'movie',
      creditRoleKeys: ['detail.directing', 'detail.writing']
    }))
  ];
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,
    h(LanguageProvider,{userProfile:{language:'it'}},
      h(React.Fragment,null,
        h(PersonFilmography,{credits:acting}),
        h(PersonFilmography,{credits:[]}),
        h(PersonFilmography,{credits,title:'Regia e Sceneggiatura',rows:1}))))));
};
window.mountTextFit = () => {
  function Heading() {
    const [width,setWidth] = useState(260);
    const [text,setText] = useState('Un titolo molto lungo che supera anche lo spazio disponibile nel contenitore');
    window.resizeFit = setWidth;
    window.changeFitText = setText;
    return h('div',{id:'fit-container',style:{width}},
      h('h3',{className:'text-single-line',id:'fit-heading'},text),
      h(CarouselHeading,{title:text,subtitle:text,titleLink:'/Cameos/movies/category/action'}));
  }
  root.render(h(StrictMode,{key:++generation},h(MemoryRouter,null,h(Heading))));
};
window.verifyNativeCache = async () => {
  const [{IndexedDBService,STORES},{MovieRepository},{SeriesRepository},{Series}] = await Promise.all([
    import('/src/storage/IndexedDBService.js'),import('/src/repository/movies/MovieRepository.js'),
    import('/src/repository/series/SeriesRepository.js'),import('/src/models/Series.js')]);
  const dbName = 'cameos-native-cache-test-'+Date.now();
  const listStorage = new IndexedDBService({dbName});
  const detailStorage = new IndexedDBService({dbName});
  const results = [];
  try {
    await Promise.all([listStorage.open(),detailStorage.open()]);
    for (const [Model,Repository,store,listMethod,details] of [
      [Movie,MovieRepository,STORES.MOVIES,'getTrendingMovies','getMovieDetails'],
      [Series,SeriesRepository,STORES.SERIES,'getTrendingSeries','getSeriesDetails']]) {
      let startWrite,finishWrite;
      const started = new Promise(resolve => { startWrite = resolve; });
      const gate = new Promise(resolve => { finishWrite = resolve; });
      const originalPutMany = listStorage.putMany.bind(listStorage);
      listStorage.putMany = async (storeName,...args) => {
        if (storeName === store) { startWrite(); await gate; }
        return originalPutMany(storeName,...args);
      };
      const backend = {
        [listMethod]:async () => ({page:1,total_pages:1,results:[new Model({id:1,title:'List',name:'List'})]}),
        [details]:async () => new Model({id:1,title:'Detail',name:'Detail',cast:[{id:42,name:'Retained credits'}]})
      };
      const listRepo = new Repository(backend,listStorage);
      const detailRepo = new Repository(backend,detailStorage);
      const params = {movieId:1,seriesId:1,language:'en-US'};
      const list = listRepo[listMethod](params);
      await started;
      await detailRepo[details](params);
      finishWrite();
      await list;
      listRepo.setOnlineOverride(false);
      const offline = await listRepo[details](params);
      results.push({native:listStorage.isNativeIndexedDB,name:offline.cast[0]?.name,
        complete:(await listStorage.getAll(store))[0].isComplete});
      listStorage.putMany = originalPutMany;
    }
    // Conditional writes still insert new records and refresh incomplete ones.
    const record = {cacheKey:'summary-test',id:2,isComplete:false,data:{title:'Old'}};
    const options = {shouldReplace:existing => !existing?.isComplete};
    await listStorage.putMany(STORES.MOVIES,[record],options);
    await detailStorage.putMany(STORES.MOVIES,[{...record,data:{title:'Updated'}}],options);
    let batchRejected = false;
    try {
      await listStorage.putMany(STORES.MOVIES,[{cacheKey:'aborted-batch',data:{}},{cacheKey:{invalid:true},data:{}}]);
    } catch { batchRejected = true; }
    return {results,refreshed:(await listStorage.get(STORES.MOVIES,record.cacheKey)).data.title,
      batchRejected,batchRolledBack:!(await listStorage.get(STORES.MOVIES,'aborted-batch'))};
  } finally {
    listStorage.close();
    detailStorage.close();
    await new Promise((resolve,reject) => {
      const request = indexedDB.deleteDatabase(dbName);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    });
  }
};
window.snapshot = () => {
  const track = document.querySelector('.carousel-track');
  const cards = [...(track?.children || [])].filter(child => !child.classList.contains('carousel-loading'));
  const style = track && getComputedStyle(track);
  return {...stats,count:cards.length,scrollLeft:track?.scrollLeft,
    available:track?.clientWidth-(parseFloat(style?.paddingLeft)||0)-(parseFloat(style?.paddingRight)||0),
    occupied:cards.length ? cards.at(-1).getBoundingClientRect().right-cards[0].getBoundingClientRect().left : 0,
    labels:cards.map(card=>card.innerText),nextEnabled:!document.querySelector('.carousel-navigation button:last-child')?.disabled};
};
</script><style>.carousel-track:not(.media-carousel-track):not(.cast-carousel-track){gap:10px;padding:0 12px}</style></body></html>`;

const chromePath = process.env.CHROME_PATH || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome');
const profile = await mkdtemp(join(tmpdir(), 'cameos-carousel-test-'));
const server = await createServer({
  root: projectPath,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [/** @type {import('vite').Plugin} */ ({ name: 'carousel-test-harness', enforce: 'post',
  transform(code, id) {
    const normalizedId = id.replaceAll('\\', '/');
    if (normalizedId.endsWith('/src/components/Carousel.jsx')) {
      return code.replace(
        /export default function Carousel\(([^)]+)\)\s*\{/,
        (match, param) => `${match} globalThis.__onCarouselRender?.(${param}?.header?.props?.titleLink);`
      );
    }
    if (normalizedId.endsWith('/src/components/media/MediaCard.jsx')) {
      return code.replace(
        /export default function MediaCard\(([^)]+)\)\s*\{/,
        (match, param) => `${match} globalThis.__onMediaCardRender?.(${param}?.item?.title || ${param}?.item?.name || '');`
      );
    }
    if (normalizedId.endsWith('/src/components/media/TrendingMediaCardSlider.jsx')) {
      return code.replace(
        /export default function TrendingMediaCardSlider\(([^)]+)\)\s*\{/,
        (match) => `${match} globalThis.__onTrendingSliderRender?.();`
      );
    }
    return null;
  },
  configureServer(vite) {
    vite.middlewares.use(async (req, res, next) => {
      if (req.url !== harnessPath) {
        next();
        return;
      }
      res.setHeader('Content-Type', 'text/html');
      res.end(await vite.transformIndexHtml(harnessPath, html));
    });
  } })]
});
let chrome;
let socket;
const sleep = ms => new Promise(resolve => { setTimeout(resolve, ms); });
try {
  await server.listen();
  const port = server.httpServer.address().port;
  chrome = spawn(chromePath, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let launchError;
  chrome.on('error', error => { launchError = error; });
  let debugPort;
  for (let i = 0; i < 100 && !debugPort; i++) {
    if (launchError) throw launchError;
    await sleep(50);
    try { debugPort = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch { /* Chrome is starting. */ }
  }
  assert.ok(debugPort, 'Chrome must expose a debugging port');
  /** @type {{type: string, url: string, webSocketDebuggerUrl: string}[]} */
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page' && target.url === 'about:blank').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Chrome timed out: ${method}`)); }, 10000);
    pending.set(id, message => { clearTimeout(timeout); message.error ? reject(new Error(message.error.message)) : resolve(message.result); });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.text + ': ' + response.exceptionDetails.exception?.description);
    return response.result.value;
  };
  const viewport = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const until = async (expression, message) => {
    for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await sleep(20); }
    assert.fail(`${message}: ${JSON.stringify(await evaluate('window.snapshot?.()'))}`);
  };
  const mount = async (width, config) => {
    await viewport(width);
    await evaluate(`window.mountFixture(${JSON.stringify(config)})`);
    await until(`window.snapshot().count === ${config.initial}`, 'Fixture must render its initial cards');
  };
  /** @returns {Promise<{calls: number, inFlight: number, maxInFlight: number, count: number, scrollLeft: number, available: number, occupied: number, labels: string[], nextEnabled: boolean}>} */
  const stable = async () => { await sleep(250); return evaluate('window.snapshot()'); };
  const next = () => evaluate(`document.querySelector('.carousel-navigation button:last-child').click()`);
  await send('Page.enable');
  await viewport(1500);
  await send('Page.navigate', { url: `http://127.0.0.1:${port}${harnessPath}` });
  await until(`typeof window.mountFixture === 'function'`, 'React harness must load');

  await mount(1600, { initial: 5, batch: 2, media: true });
  let state = await stable();
  assert.equal(state.calls, 0, 'Initial mount must not trigger automatic multi-fetch');
  assert.equal(state.count, 5);
  assert.equal(state.scrollLeft, 0);
  assert.equal(state.nextEnabled, true, 'Next button stays enabled when more remote pages exist');
  await next();
  await until('window.snapshot().calls === 1 && window.snapshot().inFlight === 0', 'Clicking next on an underfilled row loads one page');
  state = await stable();
  assert.equal(state.count, 7);
  assert.equal(state.maxInFlight, 1, 'StrictMode and resize notifications must not duplicate requests');
  assert.deepEqual(state.labels.map(label => label.split('\n').find(line => line.startsWith('Film '))), Array.from({ length: 7 }, (_, i) => `Film ${i + 1}`));
  console.log('PASS MediaCarousel loads one page on next click without automatic multi-fetch');

  await mount(1000, { initial: 2, batch: 2, cast: true, showRoles: false });
  state = await stable();
  assert.equal(state.calls, 0);
  assert.equal(await evaluate(`document.querySelectorAll('.cast-card-character, .cast-card-roles-toggle').length`), 0);
  await next();
  await until('window.snapshot().calls === 1 && window.snapshot().inFlight === 0', 'Director carousel loads one batch on manual next click');
  state = await stable();
  assert.equal(state.count, 4);
  assert.equal(state.maxInFlight, 1);
  assert.deepEqual(state.labels.map(label => label.split('\n')[0]), Array.from({ length: 4 }, (_, i) => `Person ${i + 1}`));
  console.log('PASS CastCarousel search results hide roles and paginate one batch per next click');

  await viewport(1000);
  await evaluate(`window.mountFixture(${JSON.stringify({ initial: 45, cast: true, localPagination: true })})`);
  await until('window.snapshot().count === 20', 'CastCarousel without onLoadMore must render only the initial 20 actors');
  state = await stable();
  assert.equal(state.count, 20, 'CastCarousel without onLoadMore must keep initial count at 20 before scrolling');
  assert.equal(state.nextEnabled, true, 'CastCarousel with > 20 actors must allow advancing to reveal more');
  for (let step = 0; step < 12; step++) {
    const snap = await evaluate('window.snapshot()');
    if (snap.count === 45 && !snap.nextEnabled) break;
    await next();
    await sleep(160);
  }
  await until('window.snapshot().count === 45 && !window.snapshot().nextEnabled', 'Local pagination in CastCarousel must reveal all 45 cast members and disable Next at the end');
  state = await stable();
  assert.ok(state.labels.some((label) => label.startsWith('Person 28')), 'Actors beyond index 20 (e.g. anthology cast) must become reachable');
  console.log('PASS CastCarousel local pagination reveals cast beyond initial 20 without external onLoadMore');

  await mount(1000, { initial: 7, batch: 10, delay: 100 });
  await stable();
  await next();
  await next();
  await until('window.snapshot().calls === 1 && window.snapshot().count === 17 && window.snapshot().inFlight === 0', 'Repeated clicks while loading must trigger only one fetch');
  state = await stable();
  assert.equal(state.calls, 1);
  assert.equal(state.maxInFlight, 1);
  assert.ok(state.scrollLeft > 0);
  console.log('PASS repeated next clicks keep a single fetch and advance cleanly');

  await mount(1000, { initial: 7, batch: 10, loading: true });
  await next();
  assert.equal((await stable()).calls, 0, 'Navigation must not duplicate an existing in-flight load');
  await evaluate('window.finishLoading()');
  await stable();
  await next();
  await until('window.snapshot().calls === 1 && window.snapshot().inFlight === 0', 'Next click fetches once the previous load finishes');
  assert.equal((await stable()).calls, 1);
  console.log('PASS next click respects an existing in-flight load');

  await mount(1000, { initial: 7, batch: 2, maxLoads: 1 });
  await stable();
  await next();
  await until('window.snapshot().count === 9 && window.snapshot().inFlight === 0', 'Exhausted source loads its final batch');
  await next();
  await until('window.snapshot().scrollLeft > 100 && !window.snapshot().nextEnabled', 'An exhausted source reaches its remaining tail and disables Next');
  assert.equal((await stable()).calls, 1);
  console.log('PASS final partial viewport stops at the real end of the list');

  await mount(375, { initial: 5, cast: true, hasMore: false });
  await stable();
  assert.equal(await evaluate(`document.querySelectorAll('.cast-card-character').length`), 5, 'Cast credits retain their character captions by default');
  assert.equal(await evaluate('document.querySelector(".cast-card-character").textContent'), 'Regia', 'Single cast entries must deduplicate repeated roles');
  console.log('PASS character captions remain available outside search results');

  await mount(375, { initial: 5, batch: 2 });
  assert.equal((await stable()).calls, 0, 'Mobile overflow needs no automatic fetch');
  await viewport(1200);
  assert.equal((await stable()).calls, 0, 'Widening viewport needs no automatic multi-fetch');
  await viewport(375);
  assert.equal((await stable()).calls, 0, 'Narrowing needs no new results');
  console.log('PASS responsive resizing triggers zero automatic fetches');

  await mount(1200, { initial: 2, noProgress: true });
  assert.equal((await stable()).calls, 0);
  await next();
  await until('window.snapshot().calls === 1 && window.snapshot().inFlight === 0', 'An empty or failed manual load settles');
  state = await stable();
  assert.equal(state.calls, 1, 'No progress must not cause automatic retries');
  assert.equal(state.count, 2);
  await next();
  await until('window.snapshot().calls === 2 && window.snapshot().inFlight === 0', 'Manual retry must still work');
  assert.equal((await stable()).calls, 2);
  console.log('PASS no-progress guard and manual retry');

  await mount(1200, { initial: 2, hasMore: false });
  state = await stable();
  assert.equal(state.calls, 0);
  assert.equal(state.nextEnabled, false);
  await mount(1200, { initial: 2, batch: 1, maxLoads: 1 });
  await next();
  await until('window.snapshot().calls === 1 && window.snapshot().inFlight === 0', 'The last page loads on demand');
  state = await stable();
  assert.equal(state.calls, 1);
  assert.equal(state.nextEnabled, false);
  console.log('PASS exhausted pages disable Next without extra requests');

  const swipe = (selector, from, to) => evaluate(`(()=>{const target=document.querySelector(${JSON.stringify(selector)});for(const [type,point] of [['touchstart',${JSON.stringify(from)}],['touchmove',${JSON.stringify(to)}],['touchend',null]]){const event=new Event(type,{bubbles:true});Object.defineProperty(event,'touches',{value:point?[{clientX:point[0],clientY:point[1]}]:[]});target.dispatchEvent(event);}})()`);
  await viewport(375);
  await evaluate(`window.mountTouchWidget('seasons')`);
  await until(`document.querySelector('.tv-season-selection-track')?.scrollWidth > document.querySelector('.tv-season-selection-track')?.clientWidth`, 'Season pills must render a scrollable track');
  await swipe('.tv-season-selection-viewport', [280,100], [50,102]);
  await until(`document.querySelector('.tv-season-selection-track').scrollLeft > 50`, 'Season navigation must preserve horizontal swipe behavior');
  console.log('PASS shared touch helpers preserve season navigation');

  await evaluate(`window.mountTouchWidget('trending')`);
  await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Swipe Film 1'`, 'Trending slider must render');
  await swipe('.trending-carousel-wrapper', [280,100], [50,102]);
  await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Swipe Film 2'`, 'A left swipe must show the next trending film');
  await swipe('.trending-carousel-wrapper', [50,100], [280,102]);
  await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Swipe Film 1'`, 'A right swipe must show the previous trending film');
  await swipe('.trending-carousel-wrapper', [100,100], [102,280]);
  await sleep(100);
  assert.equal(await evaluate(`document.querySelector('.trending-card-active .trending-card-title').textContent`), 'Swipe Film 1');
  console.log('PASS shared touch helpers preserve trending swipe direction and ignore vertical gestures');

  await viewport(1280);
  await send('Page.bringToFront');
  await evaluate('window.mountTrendingEdgeFixture()');
  await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Trend 1'`, 'Trending edge fixture mounts');
  assert.equal(await evaluate(`Boolean(document.querySelector('.trending-card-front p'))`), false, 'Front face must display only badges, title and detail button without plot');
  assert.equal(await evaluate('document.querySelectorAll("button.trending-card-side[type=button]").length'), 2, 'Desktop previews must be native buttons');
  assert.equal(await evaluate(`document.querySelector('.trending-card-active').classList.contains('is-flipped')`), false, 'Card must default to front face');
  await evaluate(`window.initialTrendingCard = document.querySelector('.trending-card-active'); document.querySelector('.trending-card-active .trending-card-detail-link').focus();`);
  await evaluate(`document.querySelectorAll('.trending-dots button')[4].click()`);
  await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Trend 5'`, 'Selecting fifth trending slide updates card');
  assert.equal(await evaluate('document.querySelector(".trending-card-active") === window.initialTrendingCard'), true, 'Changing slide must not remount the active card DOM node');
  await evaluate(`document.querySelector('.trending-card-active .trending-card-detail-link').focus(); window.setTrendingItems(prev => prev.slice(0, 2));`);
  await until(`document.querySelectorAll('.trending-dots button').length === 2`, 'Shrinking trending list updates dots');
  assert.equal(await evaluate(`document.querySelector('.trending-card-active .trending-card-title').textContent`), 'Trend 1', 'safeCurrentIndex must clamp out-of-bounds index when items shrink');
  assert.equal(await evaluate(`document.querySelector('.trending-dots button.active')?.getAttribute('aria-current')`), 'true', 'Active dot must stay aligned with safeCurrentIndex');
  assert.equal(await evaluate(`document.activeElement === document.querySelector('.trending-card-active .trending-card-detail-link')`), true, 'Keyboard focus on detail link must be preserved across updates');
  // Leaving mouse hover while keyboard focus stays inside the slider must keep auto-rotation paused
  await evaluate(`(() => {
    window._origTrendingInterval = window.setInterval;
    window._trendingIntervals = 0;
    window.setInterval = (callback, delay, ...args) => {
      if (delay === 7000) window._trendingIntervals += 1;
      return window._origTrendingInterval(callback, delay, ...args);
    };
    const wrapper = document.querySelector('.trending-carousel-wrapper');
    wrapper.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  })()`);
  await sleep(30);
  await evaluate(`document.querySelector('.trending-carousel-wrapper').dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))`);
  await sleep(50);
  try {
    assert.equal(await evaluate('window._trendingIntervals'), 0, 'Mouse leave must not restart auto-rotation while keyboard focus stays inside the slider');
    await evaluate(`document.querySelector('.trending-card-active .trending-card-detail-link').blur()`);
    await until('window._trendingIntervals >= 1', 'Blurring focus after mouse leave must resume auto-rotation');

    // Flip card to back face: timer must pause even when unfocused & mouse out; back displays title + plot + text link on dark bg
    await evaluate('window._trendingIntervals = 0; document.querySelector(".trending-card-active > .trending-card-flip-trigger").focus(); document.activeElement.click()');
    await until(`document.querySelector('.trending-card-active').classList.contains('is-flipped')`, 'Clicking front card must flip to back face');
    assert.equal(await evaluate(`Boolean(document.querySelector('.trending-card-front[inert][aria-hidden=true]'))`), true, 'Flipped front face must be inert and hidden from assistive tech');
    assert.equal(await evaluate(`Boolean(document.querySelector('.trending-card-back[inert]'))`), false, 'Visible back face must be interactive');
    assert.ok(await evaluate('document.activeElement.matches(".trending-card-flip-trigger[aria-pressed=true]")'), 'Focus must stay on the flip button outside the inert face');
    assert.equal(await evaluate(`document.querySelector('.trending-card-back-title').textContent.trim()`), 'Trend 1');
    assert.equal(await evaluate(`document.querySelector('.trending-card-back-overview').textContent.trim()`), 'Trama estesa per Trend 1');
    const backTypography = await evaluate(`(() => {
      const titleStyle = getComputedStyle(document.querySelector('.trending-card-back-title'));
      const plotStyle = getComputedStyle(document.querySelector('.trending-card-back-overview'));
      return { titleSize: titleStyle.fontSize, plotSize: plotStyle.fontSize, sameColor: titleStyle.color === plotStyle.color };
    })()`);
    assert.equal(backTypography.titleSize, backTypography.plotSize, 'Back title and overview must share the same font size');
    assert.equal(backTypography.sameColor, false, 'Back title must use a distinct color from overview text');
    assert.equal(await evaluate(`document.querySelector('.trending-card-back-link').getAttribute('href')`), '/Cameos/movie/1');
    await evaluate(`document.activeElement?.blur?.(); document.querySelector('.trending-carousel-wrapper').dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))`);
    await sleep(60);
    assert.equal(await evaluate('window._trendingIntervals'), 0, 'Flipped card must keep auto-rotation timer paused even after blur and mouse leave');

    // Clicking lateral card shifts current flipped card to lateral and resets to front when returning to Main
    await evaluate(`document.querySelector('.trending-card-right').click()`);
    await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Trend 2'`, 'Clicking right lateral card selects next slide');
    assert.equal(await evaluate(`document.querySelector('.trending-card-active').classList.contains('is-flipped')`), false, 'Newly selected slide must show front face');
    assert.equal(await evaluate(`document.querySelector('.trending-card-left .trending-side-title')?.textContent`), 'Trend 1', 'Previously flipped card becomes left lateral preview');
    await evaluate(`document.querySelector('.trending-card-left').click()`);
    await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Trend 1'`, 'Clicking left lateral brings Trend 1 back to Main');
    assert.equal(await evaluate(`document.querySelector('.trending-card-active').classList.contains('is-flipped')`), false, 'Returning previously flipped card to Main must display front face');

    // Navigating to detail from back face and returning back must always restore front face
    await evaluate(`document.querySelector('.trending-card-active > .trending-card-flip-trigger').click()`);
    await until(`document.querySelector('.trending-card-active').classList.contains('is-flipped')`, 'Trend 1 flips to back before detail navigation');
    await evaluate(`document.querySelector('.trending-card-back-link').click()`);
    await until(`Boolean(document.querySelector('#trending-detail-route'))`, 'Back text button must navigate to media detail route');
    await evaluate(`window.navigateTrendingTest(-1)`);
    await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Trend 1'`, 'Navigating back remounts trending slider');
    assert.equal(await evaluate(`document.querySelector('.trending-card-active').classList.contains('is-flipped')`), false, 'Returning from another page must always show front face');
  } finally {
    await evaluate(`if (window._origTrendingInterval) { window.setInterval = window._origTrendingInterval; delete window._origTrendingInterval; }`);
  }
  await evaluate(`window.setTrendingItems([]); window.setTrendingError('Trending unavailable');`);
  await until(`Boolean(document.querySelector('.trending-carousel-wrapper [role=alert]')) && Boolean(document.querySelector('.trending-carousel-wrapper button'))`, 'Trending error state must expose retry button');
  await evaluate(`document.querySelector('.trending-carousel-wrapper button').click()`);
  await until(`document.querySelector('.trending-card-active .trending-card-title')?.textContent === 'Recovered Trend'`, 'Trending retry button must recover slider');
  assert.equal(await evaluate('window.trendingRetries'), 1);
  console.log('PASS TrendingMediaCardSlider preserves DOM node/focus, 3D flip behavior, timer pause, lateral/back reset and retry recovery');

  for (const width of [2048, 1024, 375]) {
    const isMobileWidth = width < 768;
    await viewport(width);
    const rootFontSize = await evaluate('parseFloat(getComputedStyle(document.documentElement).fontSize)');
    const expectedSeasonGap = Math.round(3 * rootFontSize);
    const expectedMinLoadingHeight = Math.round(12 * rootFontSize);
    for (const count of [8, 30]) {
      await evaluate(`window.mountSeason(${count})`);
      await until(`document.querySelectorAll('.tv-episode-card').length === ${count}`, 'Season episodes must render');
      assert.equal(
        await evaluate(`Boolean(document.querySelector('.tv-episode-card .tv-episode-preferences'))`),
        false,
        'Episode preferences must remain hidden while the episode is collapsed'
      );
      await sleep(100);
      const geometry = await evaluate('window.seasonGeometry()');
      if (isMobileWidth) {
        assert.equal(geometry.maxHeight, 'none', 'Mobile episode list must remove max-height cap to expand fully');
        assert.equal(geometry.overflowY, 'visible', 'Mobile episode list must not create an internal vertical scroll container');
        assert.equal(geometry.scrollable, false, 'Mobile long seasons must expand with page scroll instead of trapping scroll');
      } else {
        assert.ok(geometry.height <= geometry.limit, 'The episode list must respect its maximum height');
        assert.equal(geometry.scrollable, count === 30, 'Long seasons must retain internal scrolling');
      }
      assert.ok(geometry.unused <= 1, 'No reserved empty space may remain below a short season');
      assert.equal(geometry.gap, expectedSeasonGap, 'The caller must control the margin between episodes and cast');
      if (count === 8) {
        await evaluate(`document.querySelector('.tv-episode-collapse-btn').click()`);
        await sleep(300);
        assert.equal(
          await evaluate(`Boolean(document.querySelector('.tv-episode-card .tv-episode-preferences'))`),
          true,
          'Episode preferences must appear when the episode is expanded'
        );
        assert.equal(
          await evaluate(`document.querySelectorAll('.tv-episode-card .tv-episode-preferences button').length`),
          3,
          'Expanded episode preferences must include watchlist, favorites, and watched controls'
        );
        if (isMobileWidth) {
          const epMobile = await evaluate(`(() => {
            const card = document.querySelector('.tv-episode-card.is-expanded');
            const still = card.querySelector('.tv-episode-still-mobile').getBoundingClientRect();
            const meta = card.querySelector('.tv-episode-mobile-meta').getBoundingClientRect();
            const group = card.querySelector('.tv-episode-mobile-meta-group').getBoundingClientRect();
            const label = card.querySelector('.tv-episode-air-date-label').getBoundingClientRect();
            const val = card.querySelector('.tv-episode-air-date-val').getBoundingClientRect();
            const dateBlock = card.querySelector('.tv-episode-air-date-block').getBoundingClientRect();
            const prefs = card.querySelector('.tv-episode-preferences--mobile').getBoundingClientRect();
            const plainBtns = card.querySelectorAll('.tv-episode-preferences--mobile .media-pref-icon-btn--plain').length;
            const rating = card.querySelector('.tv-episode-mobile-btn-row .tv-episode-rating-pill').getBoundingClientRect();
            const details = card.querySelector('.tv-episode-mobile-btn-row .tv-episode-details-btn').getBoundingClientRect();
            return {
              dateInline: Math.abs(label.top - val.top) <= 3 && val.left >= label.right,
              verticallyCenteredToStill: Math.abs((group.top + group.height / 2) - (still.top + still.height / 2)) <= 2,
              leftAlignedInMeta: Math.abs(group.left - meta.left) <= 2,
              prefsBelowDateWithGap: prefs.top >= dateBlock.bottom + 2,
              plainBtns,
              ratingAndDetailsAligned: Math.abs((rating.top + rating.height / 2) - (details.top + details.height / 2)) <= 3 && rating.right < details.left
            };
          })()`);
          assert.equal(epMobile.dateInline, true, 'Mobile episode air date must align horizontally with "In onda"');
          assert.equal(epMobile.verticallyCenteredToStill, true, 'Mobile episode date + preferences group must be vertically centered to the still height');
          assert.equal(epMobile.leftAlignedInMeta, true, 'Mobile episode date + preferences group must stay left-aligned next to the still');
          assert.equal(epMobile.prefsBelowDateWithGap, true, 'Mobile episode preference icons must sit below the air date with spacing');
          assert.equal(epMobile.plainBtns, 3, 'Mobile episode preferences must use borderless transparent icons-plain buttons');
          assert.equal(epMobile.ratingAndDetailsAligned, true, 'Mobile rating pill must sit bottom-left aligned with episode details link');
        } else {
          const epDesktop = await evaluate(`(() => {
            const card = document.querySelector('.tv-episode-card.is-expanded');
            const cardRect = card.getBoundingClientRect();
            const bar = card.querySelector('.tv-episode-preferences .media-preferences-bar');
            const btns = Array.from(bar.querySelectorAll('button'));
            const lastBtn = btns.at(-1).getBoundingClientRect();
            const details = bar.querySelector('.tv-episode-details-btn')?.getBoundingClientRect();
            if (!details) return null;
            return {
              alignedWithPills: Math.abs((lastBtn.top + lastBtn.height / 2) - (details.top + details.height / 2)) <= 3,
              rightOfPills: details.left > lastBtn.right,
              pinnedRightEdge: Math.abs(cardRect.right - details.right) <= 24
            };
          })()`);
          assert.ok(epDesktop, 'Desktop/tablet episode details link must render inside the preferences bar');
          assert.equal(epDesktop.alignedWithPills, true, 'Desktop/tablet episode details link must align vertically with preference pills');
          assert.equal(epDesktop.rightOfPills, true, 'Desktop/tablet episode details link must sit to the right of preference pills');
          assert.equal(epDesktop.pinnedRightEdge, true, 'Desktop/tablet episode details link must stay anchored to the right corner of the card');
        }
        const expanded = await evaluate('window.seasonGeometry()');
        assert.ok(expanded.unused <= 1, 'Expanding an episode must keep the section fitted to its content');
        assert.equal(expanded.gap, expectedSeasonGap);
      } else if (isMobileWidth) {
        assert.ok(
          await evaluate(`(()=>{const area=document.querySelector('.tv-episodes-content-area').getBoundingClientRect();const last=document.querySelector('.tv-episodes-scroll-container').lastElementChild.getBoundingClientRect();return area.bottom>=last.bottom-1;})()`),
          'All mobile episodes must remain completely expanded inside the section without internal scrolling'
        );
      } else {
        assert.ok(await evaluate(`(()=>{const track=document.querySelector('.tv-episodes-scroll-container');track.scrollTop=track.scrollHeight;return track.scrollTop>0;})()`), 'All episodes must remain reachable by scrolling');
      }
    }
    await evaluate('window.mountSeason(0, true)');
    await until(`Boolean(document.querySelector('.tv-episodes-loading-placeholder'))`, 'Season loading indicator must render');
    const loading = await evaluate('window.seasonGeometry()');
    assert.ok(
      loading.height >= expectedMinLoadingHeight && (isMobileWidth ? loading.height < 400 : loading.height < loading.limit),
      'Loading must use a visible, compact placeholder'
    );
    await evaluate('window.mountSeason(0)');
    await until(`Boolean(document.querySelector('.tv-episodes-content-area')) && !document.querySelector('.tv-episodes-loading-placeholder')`, 'An empty season must render');
    assert.ok((await evaluate('window.seasonGeometry()')).height < 100, 'An empty season must not reserve a full episode viewport');
    console.log('PASS season/cast spacing, expanded episodes, scrolling, loading and empty states at '+width+'px');
  }

  for (const width of [1024, 375]) {
    await viewport(width);
    const expectedSeasonGap = Math.round(3 * (await evaluate('parseFloat(getComputedStyle(document.documentElement).fontSize)')));
    await evaluate('window.mountSeriesDetail()');
    await until(`document.querySelector('.tv-episode-card .tv-episode-title')?.textContent === 'Stagione 1' && !document.querySelector('.tv-episodes-loading-placeholder')`, 'The actual series detail page must leave loading after season data arrives');
    assert.equal((await evaluate('window.seasonGeometry()')).gap, expectedSeasonGap, 'The series detail page must supply its own margin');
    assert.equal(
      await evaluate(`document.querySelectorAll('.film-detail-info-section .media-preferences-bar .media-pref-icon-btn--plain').length`),
      width < 768 ? 3 : 0,
      width < 768
        ? 'Mobile overview preferences bar must render 3 plain icon-only buttons'
        : 'Desktop overview preferences bar must keep standard pill buttons'
    );
    await evaluate(width < 768
      ? `document.querySelector('.season-dropdown-pill').click()`
      : `document.querySelectorAll('.tv-season-selection-track button')[1].click()`);
    if (width < 768) {
      await until(`document.querySelectorAll('.season-dropdown-item').length === 2`, 'The mobile season menu must open');
      await evaluate(`document.querySelectorAll('.season-dropdown-item')[1].click()`);
    }
    await until(`Boolean(document.querySelector('.tv-episodes-loading-placeholder'))`, 'Changing season must show the loading state');
    await until(`document.querySelector('.tv-episode-card .tv-episode-title')?.textContent === 'Stagione 2' && !document.querySelector('.tv-episodes-loading-placeholder')`, 'Changing season must finish loading and display the new episodes');
    await evaluate('window.restoreDetailRepositories()');
    console.log('PASS actual series detail page finishes initial loading and season changes at '+width+'px');
  }

  await viewport(1024);
  await evaluate('window.mountAppDetail()');
  await until('document.querySelector(".tv-episode-card .tv-episode-title")?.textContent === "Stagione 1" && !document.querySelector(".tv-episodes-loading-placeholder")','The actual application route must load its first season');
  await evaluate('window.savedEpisodeCard = document.querySelector(".tv-episode-card"); document.querySelector(".tv-episode-collapse-btn").click()');
  await until('window.savedEpisodeCard.classList.contains("is-expanded")','Expanding an episode card must open it immediately');
  await sleep(60);
  assert.equal(await evaluate('window.episodeRequested'), false, 'Expanding an incomplete episode card must trigger zero detail fetches');
  assert.ok(await evaluate('window.savedEpisodeCard.isConnected && window.savedEpisodeCard.classList.contains("is-expanded") && !document.querySelector(".tv-episodes-loading-placeholder")'),'Expanding an episode card must keep the card and season list mounted');
  await evaluate('document.querySelectorAll(".tv-season-selection-track button")[1].click()');
  await until('document.querySelector(".tv-episode-card .tv-episode-title")?.textContent === "Stagione 2"','The route must support selecting season two');
  await evaluate('window.navigateAppDetail("/Cameos/series/987654322")');
  await until('document.querySelector(".film-detail-title")?.textContent === "Serie 987654322" && document.querySelector(".tv-episode-card .tv-episode-title")?.textContent === "Stagione 1"','Changing series must reset its season selection and show only the new series data');
  await evaluate('window.failSeason = true; document.querySelectorAll(".tv-season-selection-track button")[1].click()');
  await until('Boolean(document.querySelector(".tv-seasons-section [role=alert]")) && !document.querySelector(".tv-episodes-loading-placeholder")','A failed season must leave loading and offer a retry');
  await evaluate('window.failSeason = false; document.querySelector(".tv-seasons-section [role=alert] button").click()');
  await until('document.querySelector(".tv-episode-card .tv-episode-title")?.textContent === "Stagione 2" && !document.querySelector(".tv-seasons-section [role=alert]")','Retry must restore the selected season');
  await evaluate('window.emptySeason = true; document.querySelectorAll(".tv-season-selection-track button")[0].click()');
  await until('!document.querySelector(".tv-episode-card") && !document.querySelector(".tv-episodes-loading-placeholder") && document.querySelector(".tv-episodes-content-area")?.textContent.includes("Nessun risultato")','An empty season must finish loading without showing stale episodes');
  await evaluate('window.episodeRequested = false; window.navigateAppDetail("/Cameos/series/987654322/season/2/episode/1")');
  await until('window.episodeRequested','The episode route must request its native episode model');
  await evaluate('window.finishEpisode()');
  await until('document.querySelector(".episode-detail-page h1")?.textContent === "Dettagli episodio" && Boolean(document.querySelector(".media-detail-card"))','The episode title and technical sheet must render through getName');
  await evaluate('window.restoreAppDetailRepositories()');
  console.log('PASS actual App route preserves expanded episodes, resets changed series, and handles failed/retried/empty seasons');
  console.log('PASS episode route and technical sheet use the native name getter');

  const nativeCache = await evaluate('window.verifyNativeCache()');
  assert.deepEqual(nativeCache.results,[{native:true,name:'Retained credits',complete:true},{native:true,name:'Retained credits',complete:true}]);
  assert.equal(nativeCache.refreshed,'Updated');
  assert.equal(nativeCache.batchRejected,true);
  assert.equal(nativeCache.batchRolledBack,true,'A failed batch must not commit records queued before the error');
  console.log('PASS native IndexedDB preserves full movie/series details across concurrent connections and refreshes incomplete records');

  for (const [kind,width] of [['movie',393],['tv',393],['movie',1600],['tv',1600]]) {
    await viewport(width);
    await evaluate('window.mountHome('+JSON.stringify(kind)+')');
    await until('window.homeStats.initialCalls > 0 && Boolean(document.querySelector(".cameos-loading-screen"))', 'Home shows LoadingScreen while awaiting initial data');
    await evaluate('window.finishHomeTrending()');
    await until('!document.querySelector(".cameos-loading-screen") && Boolean(document.querySelector(".trending-card-active"))', 'Home reveals as soon as initial data arrives without waiting for offscreen categories');
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".main-page")).visibility'), 'visible');
    assert.ok(await evaluate('Boolean(document.querySelector(".catalog-placeholder-track"))'), 'Pending category renders placeholder track independently');
    if (process.env.CATALOG_SCREENSHOTS) {
      const shot = await send('Page.captureScreenshot', {format:'png'});
      const path = join(tmpdir(), 'cameos-catalog-'+kind+'-'+width+'.png');
      await writeFile(path, Buffer.from(shot.data, 'base64'));
      console.log('Screenshot: '+path);
    }
    await evaluate('window.finishHomeCategory()');
    await until('!document.querySelector(".catalog-placeholder-track")', 'Ready categories replace their placeholders independently');
    assert.equal(await evaluate('window.homeStats.fillCalls'), 0, 'Initial home load does not run automatic multi-fetch');
    await evaluate('document.querySelector(".media-carousel .carousel-navigation button:last-child").click()');
    await evaluate('window.finishHomeFill()');
    await until('window.homeStats.fillCalls === 1 && !document.querySelector(".carousel-loading")', 'Manual next click loads page 2');
    assert.equal(await evaluate('Boolean(document.querySelector(".cameos-loading-screen"))'), false);
    await evaluate('window.restoreHome()');
    console.log('PASS initial LoadingScreen + progressive catalog render: '+kind+' at '+width+'px, placeholders, manual next and offscreen requests');
  }

  for (const kind of ['movie','tv']) {
    await evaluate('window.mountHome('+JSON.stringify(kind)+',true)');
    await until('window.homeStats.initialCalls > 0', 'Failure fixture starts');
    await evaluate('window.finishHomeTrending(); window.finishHomeCategory(); window.finishHomeFill()');
    await until('document.querySelectorAll(".main-page [role=alert]").length === 1', 'Failed category request shows local error');
    assert.ok(await evaluate('Boolean(document.querySelector(".trending-card-active"))'), 'Other content survives section errors');
    await until('!document.querySelector(".cameos-loading-screen, .catalog-placeholder-track")', 'Errors settle without trapping the page behind a loader');
    await evaluate('window.restoreHome()');
    console.log('PASS independent '+kind+' catalog errors');
  }

  await viewport(1280);
  await evaluate('window.mountMoviesRetryAndRevisit()');
  await until('!document.querySelector(".cameos-loading-screen") && document.querySelectorAll(".main-page [role=alert] button").length === 1', 'Failed war category must offer local retry button');
  await evaluate('window.recoverMoviesSections(); document.querySelector(".main-page [role=alert] button").click()');
  await until('document.querySelectorAll(".main-page [role=alert]").length === 0 && [...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "war IT 100")', 'Retry button must recover failed war category');
  // Let the newly mounted war Carousel finish its initial ResizeObserver/rAF scroll measurement before arming render spies.
  await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  // Verify loadMore on one movie carousel does not re-render any other Carousel, sibling MediaCard, or TrendingMediaCardSlider
  await evaluate(`(() => {
    window.__carouselRenders = {};
    window.__cardPrefixes = {};
    window.__trendingRenders = 0;
    window.__onCarouselRender = (link) => {
      const key = String(link || '').split('/').pop() || 'unknown';
      window.__carouselRenders[key] = (window.__carouselRenders[key] || 0) + 1;
    };
    window.__onMediaCardRender = (title) => {
      const prefix = String(title || '').split(' ')[0] || 'unknown';
      window.__cardPrefixes[prefix] = (window.__cardPrefixes[prefix] || 0) + 1;
    };
    window.__onTrendingSliderRender = () => { window.__trendingRenders++; };
    const actionCarousel = document.querySelector('.media-carousel .media-carousel-title-link[href$="/action"]').closest('.media-carousel');
    actionCarousel.querySelector('.carousel-navigation button:last-child').click();
  })()`);
  await until('document.querySelector(".media-carousel .media-carousel-title-link[href$=\\"/action\\"]").closest(".media-carousel").querySelectorAll(".media-carousel-item").length === 24', 'Clicking next on action carousel must append page 2');
  const movieLoadMoreRenders = await evaluate(`(() => {
    const result = {
      carousels: { ...window.__carouselRenders },
      cards: { ...window.__cardPrefixes },
      trending: window.__trendingRenders
    };
    delete window.__onCarouselRender;
    delete window.__onMediaCardRender;
    delete window.__onTrendingSliderRender;
    return result;
  })()`);
  assert.ok((movieLoadMoreRenders.carousels.action || 0) >= 1, 'Active action carousel must re-render on loadMore');
  assert.deepEqual(
    Object.keys(movieLoadMoreRenders.carousels).filter((key) => key !== 'action'),
    [],
    `loadMore on action must not re-render any other movie carousel (got ${JSON.stringify(movieLoadMoreRenders.carousels)})`
  );
  assert.deepEqual(
    Object.keys(movieLoadMoreRenders.cards).filter((key) => key !== 'action'),
    [],
    `loadMore on action must not re-render cards from any other movie carousel (got ${JSON.stringify(movieLoadMoreRenders.cards)})`
  );
  assert.equal(movieLoadMoreRenders.trending, 0, 'loadMore on action must not re-render TrendingMediaCardSlider');
  await evaluate('window.switchMoviesLanguage("en")');
  await until('[...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "war EN 100")', 'Language switch must translate movie titles');
  await evaluate('window.toggleMoviesMount(false)');
  await until('Boolean(document.querySelector("#other-page"))', 'Navigating away unmounts Movies');
  await evaluate('window.toggleMoviesMount(true)');
  await until('!document.querySelector(".cameos-loading-screen") && [...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "war EN 100")', 'Returning to Movies remounts cleanly with retained data');
  await evaluate('window.switchMoviesLanguage("it")');
  await until('[...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "war IT 100")', 'Restoring Italian language updates movie titles');
  await evaluate('window.restoreMoviesEdge()');
  console.log('PASS Movies.jsx section retry recovery, language switch and clean navigation revisit');

  await evaluate('window.mountSeriesRetryAndRevisit()');
  await until('!document.querySelector(".cameos-loading-screen") && document.querySelectorAll(".main-page [role=alert] button").length === 1', 'Failed soap category on TVSeries must offer local retry button');
  await evaluate('window.recoverSeriesSections(); document.querySelector(".main-page [role=alert] button").click()');
  await until('document.querySelectorAll(".main-page [role=alert]").length === 0 && [...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "soap IT 100")', 'Retry button on TVSeries must recover failed soap category');
  // Let the newly mounted soap Carousel finish its initial ResizeObserver/rAF scroll measurement before arming render spies.
  await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  // Verify loadMore on one TV series carousel does not re-render any other Carousel, sibling MediaCard, or TrendingMediaCardSlider
  await evaluate(`(() => {
    window.__carouselRenders = {};
    window.__cardPrefixes = {};
    window.__trendingRenders = 0;
    window.__onCarouselRender = (link) => {
      const key = String(link || '').split('/').pop() || 'unknown';
      window.__carouselRenders[key] = (window.__carouselRenders[key] || 0) + 1;
    };
    window.__onMediaCardRender = (title) => {
      const prefix = String(title || '').split(' ')[0] || 'unknown';
      window.__cardPrefixes[prefix] = (window.__cardPrefixes[prefix] || 0) + 1;
    };
    window.__onTrendingSliderRender = () => { window.__trendingRenders++; };
    const crimeCarousel = document.querySelector('.media-carousel .media-carousel-title-link[href$="/crime"]').closest('.media-carousel');
    crimeCarousel.querySelector('.carousel-navigation button:last-child').click();
  })()`);
  await until('document.querySelector(".media-carousel .media-carousel-title-link[href$=\\"/crime\\"]").closest(".media-carousel").querySelectorAll(".media-carousel-item").length === 24', 'Clicking next on crime carousel must append page 2');
  const seriesLoadMoreRenders = await evaluate(`(() => {
    const result = {
      carousels: { ...window.__carouselRenders },
      cards: { ...window.__cardPrefixes },
      trending: window.__trendingRenders
    };
    delete window.__onCarouselRender;
    delete window.__onMediaCardRender;
    delete window.__onTrendingSliderRender;
    return result;
  })()`);
  assert.ok((seriesLoadMoreRenders.carousels.crime || 0) >= 1, 'Active crime carousel must re-render on loadMore');
  assert.deepEqual(
    Object.keys(seriesLoadMoreRenders.carousels).filter((key) => key !== 'crime'),
    [],
    `loadMore on crime must not re-render any other series carousel (got ${JSON.stringify(seriesLoadMoreRenders.carousels)})`
  );
  assert.deepEqual(
    Object.keys(seriesLoadMoreRenders.cards).filter((key) => key !== 'crime'),
    [],
    `loadMore on crime must not re-render cards from any other series carousel (got ${JSON.stringify(seriesLoadMoreRenders.cards)})`
  );
  assert.equal(seriesLoadMoreRenders.trending, 0, 'loadMore on crime must not re-render TrendingMediaCardSlider');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".media-carousel .media-carousel-title-link"), el => el.getAttribute("href").split("/").pop())'),
    ['upcoming','crime','drama','comedy','sciFiFantasy','animation','mystery','actionAdventure','family','kids','warPolitics','western','soap','talk'],
    'TVSeries must render all 14 categories in exact visual order with kids between family and warPolitics and talk at the end'
  );
  await evaluate('window.switchSeriesLanguage("en")');
  await until('[...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "soap EN 100")', 'TVSeries language switch must translate series titles');
  await evaluate('window.toggleSeriesMount(false)');
  await until('Boolean(document.querySelector("#other-page"))', 'Navigating away unmounts TVSeries');
  await evaluate('window.toggleSeriesMount(true)');
  await until('!document.querySelector(".cameos-loading-screen") && [...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "soap EN 100")', 'Returning to TVSeries remounts cleanly with retained data');
  await evaluate('window.switchSeriesLanguage("it")');
  await until('[...document.querySelectorAll(".media-card-title")].some(el => el.textContent === "soap IT 100")', 'Restoring Italian language on TVSeries updates series titles');
  await evaluate('window.restoreSeriesEdge()');
  console.log('PASS TVSeries.jsx 14-category order with kids and talk, section retry recovery, language switch and clean revisit');

  await viewport(1280);
  await evaluate('window.mountMovieDetailEdge("error")');
  await until('Boolean(document.querySelector(".page-not-found [role=alert]")) && document.querySelectorAll("button").length >= 2', 'MovieDetail network error must render PageNotFound alert with Retry button');
  assert.ok(!(await evaluate('document.body.textContent')).includes('Pagina non trovata'), 'Network error must not masquerade as 404 Page not found');
  await evaluate('window.setMovieDetailMode("ok"); [...document.querySelectorAll("button")].find(btn => btn.textContent.trim() === "Riprova").click()');
  await until('document.querySelector(".film-detail-title")?.textContent === "Film Dettaglio IT" && !document.querySelector(".cameos-loading-screen")', 'Clicking Retry on MovieDetail must recover full page');
  assert.equal(await evaluate('window.movieDetailEdgeStats.detailCalls.at(-1)?.force'), true, 'Retry must pass force:true to loadMovieDetails');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".cast-card:not(:has(.cast-card-uncredited-slot)) .cast-card-name"), el => el.textContent.trim())'),
    ['Attore Principale', 'Co-star 2', 'Co-star 3', 'Co-star 4', 'Co-star 5', 'Co-star 6', 'Co-star 7', 'Co-star 8'],
    'CastCarousel on MovieDetail must exclude actors already shown in CameoCarousel'
  );
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".cast-card:has(.cast-card-uncredited-slot) .cast-card-name"), el => el.textContent.trim())'),
    ['Star Cameo'],
    'CameoCarousel must show derived cameo and exclude top-8 main cast member even when playing Himself'
  );
  assert.ok(await evaluate('document.querySelector(".provider-name")?.textContent === "Netflix"'), 'Rehydrated IndexedDB watch providers must render cleanly without JSX model instantiation');
  assert.equal(await evaluate('document.querySelector(".media-overview-rating-badge.is-cameos .media-rating-scale")?.textContent?.trim()'), '/5', 'Cameos rating pill with votes must display /5 scale');
  assert.deepEqual(
    await evaluate('(() => { const related = document.querySelector(".media-carousel"); const cameo = [...document.querySelectorAll(".responsive-carousel")].find((el) => el.textContent.includes("Star Cameo")); const reviews = [...document.querySelectorAll("section")].find((el) => el.textContent.includes("Recensioni")); return { title: related?.querySelector("h2")?.textContent.trim(), count: related?.querySelectorAll(".media-carousel-item").length || 0, afterCameo: Boolean(cameo && related && (cameo.compareDocumentPosition(related) & Node.DOCUMENT_POSITION_FOLLOWING)), beforeReviews: Boolean(related && reviews && (related.compareDocumentPosition(reviews) & Node.DOCUMENT_POSITION_FOLLOWING)) }; })()'),
    { title: 'Potrebbe interessarti anche', count: 25, afterCameo: true, beforeReviews: true },
    'MovieDetail must show single-page related movies between CameoCarousel and ReviewSection with zero extra requests'
  );
  const detailCallsBeforeSwitch = await evaluate('window.movieDetailEdgeStats.detailCalls.length');
  await evaluate('window.savedMovieDetailRoot = document.querySelector(".film-detail-page"); window.switchMovieDetailLanguage("en")');
  await until('document.querySelector(".film-detail-title")?.textContent === "Detail Movie EN"', 'Language switch on MovieDetail must load and translate live');
  assert.equal(await evaluate('document.querySelector(".media-carousel h2")?.textContent.trim()'), 'You might also like', 'Related movies carousel title must translate live to EN');
  assert.equal(await evaluate('window.savedMovieDetailRoot.isConnected && !document.querySelector(".cameos-loading-screen")'), true, 'Language switch must keep MovieDetail mounted without LoadingScreen');
  assert.equal(await evaluate('window.movieDetailEdgeStats.detailCalls.length'), detailCallsBeforeSwitch + 1, 'Language switch must request the new language through MovieRepository');
  assert.equal(await evaluate('window.movieDetailEdgeStats.detailCalls.at(-1)?.language'), 'en-US', 'Language switch must request en-US from MovieRepository');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".genre-pill"), el => el.textContent.trim())'),
    ['Action', 'Sci-Fi'],
    'MovieDetail genre pills must follow active langKey instead of localStorage'
  );
  assert.ok((await evaluate('document.querySelector(".media-detail-card")?.textContent')).includes('$120 Million'), 'Budget must translate live to EN');
  assert.ok((await evaluate('document.querySelector(".media-detail-card")?.textContent')).includes('Not disclosed'), 'Revenue must translate live to EN');
  assert.ok((await evaluate('document.querySelector(".media-detail-status-badge")?.textContent')).includes('Released'), 'Status label must translate live to EN');
  await evaluate('window.switchMovieDetailLanguage("it")');
  await until('document.querySelector(".film-detail-title")?.textContent === "Film Dettaglio IT"', 'Restoring Italian language updates MovieDetail immediately');
  await evaluate('window.restoreMovieDetailEdge()');
  await evaluate('window.mountMovieDetailEdge("not-found")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata")', 'True missing movie must display generic PageNotFound');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'True not-found must not show error alert or retry button');
  await evaluate('window.restoreMovieDetailEdge()');
  await evaluate('window.mountMovieDetailEdge("ok", "/movie/abc")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata") && !document.querySelector(".cameos-loading-screen")', 'Malformed non-numeric movie route must render PageNotFound instead of infinite LoadingScreen');
  assert.equal(await evaluate('window.movieDetailEdgeStats.detailCalls.length'), 0, 'Malformed non-numeric movie route must make zero repository calls');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'Malformed movie route must not show error alert');
  await evaluate('window.restoreMovieDetailEdge()');
  console.log('PASS MovieDetail.jsx error/retry recovery, true not-found, malformed route guard, per-language live switch and rehydrated providers');

  await evaluate('window.setCameosOffline(false); window.mountTrailerNetworkEdge()');
  await until('Boolean(document.querySelector(".media-trailer-trigger"))', 'MediaTrailerCard trigger must render online');
  try {
    await evaluate('document.querySelector(".media-trailer-trigger").click()');
    await until('Boolean(document.querySelector("dialog:modal"))', 'Clicking trailer trigger online must open modal');
    await evaluate('window.setCameosOffline(true)');
    await until('!document.querySelector("dialog")', 'Going offline must close the open trailer modal');
    await evaluate('window.setCameosOffline(false)');
    await sleep(60);
    assert.equal(await evaluate('Boolean(document.querySelector("dialog"))'), false, 'Returning online must NOT reopen the trailer modal automatically');
    await evaluate('window.setCameosOffline(true)');
    await sleep(30);
    await evaluate('document.querySelector(".media-trailer-trigger").click()');
    await until('Boolean(document.querySelector(".media-trailer-offline-box[role=alert]"))', 'Clicking trailer trigger offline must show offline notice');
    await evaluate('window.setCameosOffline(false)');
    await until('!document.querySelector(".media-trailer-offline-box")', 'Returning online must hide offline notice');
    await evaluate('window.setCameosOffline(true)');
    await sleep(60);
    assert.equal(await evaluate('Boolean(document.querySelector(".media-trailer-offline-box"))'), false, 'Going offline again must NOT resurrect previous offline notice automatically');
  } finally {
    await evaluate('window.setCameosOffline(null)');
  }
  console.log('PASS MediaTrailerCard resets modal and offline notice across online/offline transitions');

  await viewport(1280);
  await evaluate('window.mountSeriesDetailEdge("error")');
  await until('Boolean(document.querySelector(".page-not-found [role=alert]")) && document.querySelectorAll("button").length >= 2', 'TVSeriesDetail network error must render PageNotFound alert with Retry button even if season 1 resolves in parallel');
  assert.ok(!(await evaluate('document.body.textContent')).includes('Pagina non trovata'), 'Network error must not masquerade as 404 Page not found');
  await evaluate('window.setSeriesDetailMode("ok"); [...document.querySelectorAll("button")].find(btn => btn.textContent.trim() === "Riprova").click()');
  await until('document.querySelector(".film-detail-title")?.textContent === "Serie Dettaglio IT" && !document.querySelector(".cameos-loading-screen") && Boolean(document.querySelector(".tv-episode-card"))', 'Clicking Retry on TVSeriesDetail must recover full page and season episodes');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.detailCalls.at(-1)?.force'), true, 'Series retry must pass force:true');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.seasonCalls.at(-1)?.force'), true, 'Series retry must pass force:true to active season');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".cast-card:not(:has(.cast-card-uncredited-slot)) .cast-card-name"), el => el.textContent.trim())'),
    ['Regular Lead'],
    'CastCarousel on TVSeriesDetail must exclude actors already shown in CameoCarousel'
  );
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".cast-card:has(.cast-card-uncredited-slot) .cast-card-name"), el => el.textContent.trim())'),
    ['Guest Star'],
    'CameoCarousel on TVSeriesDetail must show derived cameo and exclude regular cast'
  );
  assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-trailer-label"))'), false, 'Desktop trailer box must not display a redundant season label underneath');
  assert.equal(await evaluate('document.querySelectorAll(".film-detail-info-section .media-preferences-bar button").length'), 3, 'Hero MediaPreferencesBar must render only watchlist, favorites and watched buttons without like');
  assert.equal(await evaluate('Boolean(document.querySelector(".media-preferences-bar .media-pref-like-btn"))'), false, 'MediaPreferencesBar must not render any like button');
  assert.equal(await evaluate('Boolean(document.querySelector(".media-preferences-bar .media-pref-tone--red"))'), true, 'Favorites button must use red tone');
  assert.equal(await evaluate('Boolean(document.querySelector(".media-preferences-bar .media-pref-tone--amber"))'), false, 'Favorites button must no longer use amber/yellow tone');
  assert.equal(await evaluate('Boolean(document.querySelector(".media-preferences-bar .bi-heart, .media-preferences-bar .bi-heart-fill"))'), true, 'Favorites button in MediaPreferencesBar must use heart icon');
  assert.ok((await evaluate('document.querySelector(".media-overview-rating-badge.is-tmdb .media-rating-value")?.textContent || ""')).includes('/10'), 'TMDb rating pill must show /10 scale');
  assert.equal(await evaluate('document.querySelector(".media-overview-rating-badge.is-cameos .media-rating-scale")?.textContent || null'), null, 'Cameos rating pill without votes must not append /5 to N/D');
  assert.ok((await evaluate('document.querySelector(".tv-episodes-container .tv-seasons-subtitle")?.textContent')).includes('1 Episodio'), 'Single-episode season must use singular Episodio label');
  assert.equal(await evaluate('document.querySelector(".tv-episode-card")?.hasAttribute("role")'), false, 'TVEpisodeCard outer container must not nest role=button around inner button and link');
  assert.deepEqual(
    await evaluate('(() => { const related = document.querySelector(".media-carousel"); const cameo = [...document.querySelectorAll(".responsive-carousel")].find((el) => el.textContent.includes("Guest Star")); const reviewSections = [...document.querySelectorAll("section.review-section")]; const seriesReviews = reviewSections.at(-1); const targetBadges = Array.from(seriesReviews?.querySelectorAll(".review-target-badge") || [], el => el.textContent.trim()); return { title: related?.querySelector("h2")?.textContent.trim(), count: related?.querySelectorAll(".media-carousel-item").length || 0, reviewSectionsCount: reviewSections.length, targetBadges, afterCameo: Boolean(cameo && related && (cameo.compareDocumentPosition(related) & Node.DOCUMENT_POSITION_FOLLOWING)), beforeReviews: Boolean(related && seriesReviews && (related.compareDocumentPosition(seriesReviews) & Node.DOCUMENT_POSITION_FOLLOWING)) }; })()'),
    { title: 'Potrebbe interessarti anche', count: 25, reviewSectionsCount: 1, targetBadges: ['Stagione 1', 'Stagione 1 - Episodio 2'], afterCameo: true, beforeReviews: true },
    'TVSeriesDetail must show a single bottom ReviewSection aggregating series/season/episode reviews with target badges'
  );
  await evaluate('window.savedSeriesDetailRoot = document.querySelector(".tv-series-detail-page"); window.savedEpCard = document.querySelector(".tv-episode-card"); document.querySelector(".tv-episode-collapse-btn").click()');
  await until('document.querySelector(".tv-episode-card .tv-episode-title")?.textContent === "Pilota IT" && document.querySelector(".tv-episode-card")?.classList.contains("is-expanded")', 'Expanding incomplete episode must show season episode data immediately');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.episodeCalls.length'), 0, 'Expanding an episode card on TVSeriesDetail must trigger zero getEpisodeDetails calls');
  const seriesCallsBeforeSwitch = await evaluate('window.seriesDetailEdgeStats.detailCalls.length');
  const seasonCallsBeforeSwitch = await evaluate('window.seriesDetailEdgeStats.seasonCalls.length');
  await evaluate('window.switchSeriesDetailLanguage("en")');
  await until('document.querySelector(".film-detail-title")?.textContent === "Detail Series EN" && document.querySelector(".tv-episode-card .tv-episode-title")?.textContent === "Pilot EN"', 'Language switch on TVSeriesDetail must load and translate series, season and expanded episode live');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.episodeCalls.length'), 0, 'Language switch with an expanded episode card must still trigger zero getEpisodeDetails calls');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".review-target-badge"), el => el.textContent.trim())'),
    ['Season 1', 'Season 1 - Episode 2'],
    'Aggregated review target badges must translate live to EN'
  );
  assert.equal(await evaluate('document.querySelector(".media-carousel h2")?.textContent.trim()'), 'You might also like', 'Related series carousel title must translate live to EN');
  assert.equal(await evaluate('window.savedSeriesDetailRoot.isConnected && window.savedEpCard.isConnected && window.savedEpCard.classList.contains("is-expanded") && !document.querySelector(".cameos-loading-screen")'), true, 'Language switch must keep TVSeriesDetail and expanded episode card mounted without LoadingScreen');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.detailCalls.length'), seriesCallsBeforeSwitch + 1, 'Language switch must request en-US series details via repository');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.detailCalls.at(-1)?.language'), 'en-US');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.seasonCalls.length'), seasonCallsBeforeSwitch + 1, 'Language switch must request en-US season details via repository');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.seasonCalls.at(-1)?.language'), 'en-US');
  assert.ok((await evaluate('document.querySelector(".tv-episodes-container .tv-seasons-subtitle")?.textContent')).includes('1 Episode'), 'Single-episode label must translate live to EN singular');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".genre-pill"), el => el.textContent.trim())'),
    ['Drama', 'Sci-Fi & Fantasy'],
    'TVSeriesDetail genre pills must translate live to EN'
  );
  await evaluate('window.switchSeriesDetailLanguage("it")');
  await until('document.querySelector(".film-detail-title")?.textContent === "Serie Dettaglio IT"', 'Restoring Italian language updates TVSeriesDetail immediately');
  // Let the TVEpisodeCard grid-template-rows expand transition settle before snapshotting layout height.
  await sleep(350);
  const measureSeasonLayout = () => evaluate('(() => { const sec = document.querySelector(".tv-seasons-section").getBoundingClientRect(); const area = document.querySelector(".tv-episodes-content-area").getBoundingClientRect(); const cast = document.querySelector(".responsive-carousel").getBoundingClientRect(); return { areaHeight: Math.round(area.height), castOffset: Math.round(cast.top - sec.top) }; })()');
  const layoutBeforeS2 = await measureSeasonLayout();
  await evaluate('document.querySelectorAll(".tv-season-selection-track button")[1].click()');
  await until('Boolean(document.querySelector(".tv-episodes-loading-placeholder"))', 'Switching to season 2 must enter loading state');
  const layoutDuringS2 = await measureSeasonLayout();
  assert.ok(Math.abs(layoutDuringS2.areaHeight - layoutBeforeS2.areaHeight) <= 1, `Short-season switch loading must preserve content height (${layoutBeforeS2.areaHeight} -> ${layoutDuringS2.areaHeight})`);
  assert.ok(Math.abs(layoutDuringS2.castOffset - layoutBeforeS2.castOffset) <= 1, `Short-season switch loading must keep CastCarousel offset stable (${layoutBeforeS2.castOffset} -> ${layoutDuringS2.castOffset})`);
  await until('document.querySelectorAll(".tv-episode-card").length === 12 && !document.querySelector(".tv-episodes-loading-placeholder")', 'Season 2 episodes must finish loading');
  assert.ok((await evaluate('document.querySelector(".tv-episodes-container .tv-seasons-subtitle")?.textContent')).includes('Stagione 2'));
  assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-trailer-label"))'), false);
  assert.equal(await evaluate('document.querySelectorAll(".tv-season-selection-track button")[1].getAttribute("aria-pressed")'), 'true');
  const layoutBeforeS3 = await measureSeasonLayout();
  assert.ok(layoutBeforeS3.areaHeight > 500, `12-episode season must expand well above default loader height (got ${layoutBeforeS3.areaHeight})`);
  await evaluate('document.querySelector(".tv-episodes-scroll-container").scrollTop = 180; document.querySelectorAll(".tv-season-selection-track button")[2].click()');
  await until('Boolean(document.querySelector(".tv-episodes-loading-placeholder"))', 'Switching from tall season 2 to season 3 must enter loading state');
  const layoutDuringS3 = await measureSeasonLayout();
  assert.ok(Math.abs(layoutDuringS3.areaHeight - layoutBeforeS3.areaHeight) <= 1, `Tall-season switch loading must not collapse content area (${layoutBeforeS3.areaHeight} -> ${layoutDuringS3.areaHeight})`);
  assert.ok(Math.abs(layoutDuringS3.castOffset - layoutBeforeS3.castOffset) <= 1, `Tall-season switch loading must not jump CastCarousel upward (${layoutBeforeS3.castOffset} -> ${layoutDuringS3.castOffset})`);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".tv-episodes-scroll-container")).visibility'), 'hidden', 'Previous season container must remain invisible in layout during loading');
  assert.equal(await evaluate('Boolean(document.querySelector(".tv-episodes-scroll-container[inert][aria-hidden=true]"))'), true, 'Hidden previous season container must be inert and aria-hidden during loading');
  assert.ok((await evaluate('document.querySelector(".tv-episodes-container .tv-seasons-subtitle")?.textContent')).includes('Stagione 3'), 'Season heading must update immediately while loading');
  await until('document.querySelectorAll(".tv-episode-card").length === 12 && !document.querySelector(".tv-episodes-loading-placeholder") && document.querySelector(".tv-episode-card .tv-episode-title")?.textContent === "Episodio S3-1 IT"', 'Season 3 episodes must finish loading');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".tv-episodes-scroll-container")).visibility'), 'visible', 'Loaded season container must return visible');
  assert.equal(await evaluate('document.querySelector(".tv-episodes-scroll-container").scrollTop'), 0, 'Newly loaded season scroll container must reset scrollTop to 0');
  assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-trailer-label"))'), false, 'Desktop trailer box must keep redundant season label removed after loading a season without trailer');
  const layoutAfterS3 = await measureSeasonLayout();
  assert.ok(Math.abs(layoutAfterS3.castOffset - layoutBeforeS3.castOffset) <= 1, `Switching from trailer season 2 to no-trailer season 3 must keep CastCarousel offset stable (${layoutBeforeS3.castOffset} -> ${layoutAfterS3.castOffset})`);
  await evaluate('window.restoreSeriesDetailEdge()');
  await evaluate('window.mountSeriesDetailEdge("not-found")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata")', 'True missing series must display generic PageNotFound');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'True not-found series must not show error alert or retry button');
  await evaluate('window.restoreSeriesDetailEdge()');
  await evaluate('window.mountSeriesDetailEdge("ok", "/series/888?season=99")');
  await until('document.querySelector(".film-detail-title")?.textContent === "Serie Dettaglio IT" && document.querySelector(".tv-episodes-container .tv-seasons-subtitle")?.textContent.includes("Stagione 1")', 'Out-of-bounds ?season=99 must clamp to Season 1');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.seasonCalls.every(c => Number(c.seasonNumber) === 1)'), true, 'Out-of-bounds ?season=99 must never request season 99 from repository');
  await evaluate('window.restoreSeriesDetailEdge()');
  await evaluate('window.mountSeriesDetailEdge("ok", "/series/abc")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata") && !document.querySelector(".cameos-loading-screen")', 'Malformed non-numeric series route must render PageNotFound instead of infinite LoadingScreen');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.detailCalls.length'), 0, 'Malformed non-numeric series route must make zero series repository calls');
  assert.equal(await evaluate('window.seriesDetailEdgeStats.seasonCalls.length'), 0, 'Malformed non-numeric series route must make zero season repository calls');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'Malformed series route must not show error alert');
  await evaluate('window.restoreSeriesDetailEdge()');
  console.log('PASS TVSeriesDetail.jsx error/retry race safety, Option 1A series cameos, live bilingual translation, borderless trailer box, ?season clamping and malformed route guard');

  await viewport(1280);
  await evaluate('window.mountEpisodeDetailEdge("error")');
  await until('Boolean(document.querySelector(".page-not-found [role=alert]")) && document.querySelectorAll("button").length >= 2', 'TVSeriesEpisodeDetail network error must render PageNotFound alert with Retry button');
  assert.ok(!(await evaluate('document.body.textContent')).includes('Pagina non trovata'), 'Network error must not masquerade as 404 Page not found');
  await evaluate('window.setEpisodeDetailMode("ok"); [...document.querySelectorAll("button")].find(btn => btn.textContent.trim() === "Riprova").click()');
  await until('document.querySelector(".episode-detail-page h1")?.textContent === "Episodio Dettaglio IT" && !document.querySelector(".cameos-loading-screen")', 'Clicking Retry on TVSeriesEpisodeDetail must recover episode page');
  assert.equal(await evaluate('window.episodeDetailEdgeStats.episodeCalls.at(-1)?.force'), true, 'Episode retry must pass force:true');
  assert.ok((await evaluate('document.querySelector(".crew-credits-title")?.closest("section")?.textContent || ""')).includes('Director Ep'), 'TVSeriesEpisodeDetail must render episode directors via CrewCredits');
  assert.ok((await evaluate('document.querySelector(".crew-credits-title")?.closest("section")?.textContent || ""')).includes('Writer Ep'), 'TVSeriesEpisodeDetail must render episode writers via CrewCredits');
  assert.equal(
    await evaluate('Array.from(document.querySelectorAll(".cast-card:not(:has(.cast-card-uncredited-slot)) .cast-card-name"), el => el.textContent.trim()).includes("Stan Lee")'),
    false,
    'CastCarousel on TVSeriesEpisodeDetail must exclude actors already shown in CameoCarousel'
  );
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".cast-card:has(.cast-card-uncredited-slot) .cast-card-name"), el => el.textContent.trim())'),
    ['Stan Lee'],
    'CameoCarousel on TVSeriesEpisodeDetail must display episode cameos'
  );
  const castCameoLayout = await evaluate(`(() => {
    const sections = Array.from(document.querySelectorAll('.responsive-carousel'));
    const castSec = sections.find(s => s.querySelector('.cast-card:not(:has(.cast-card-uncredited-slot))'));
    const cameoSec = sections.find(s => s.querySelector('.cast-card:has(.cast-card-uncredited-slot)'));
    const measureGap = (sec) => {
      const title = sec.querySelector('.media-carousel-title').getBoundingClientRect();
      const avatar = sec.querySelector('.cast-card-avatar').getBoundingClientRect();
      return Math.round(avatar.top - title.bottom);
    };
    const cameoCard = cameoSec.querySelector('.cast-card');
    const avatarRect = cameoCard.querySelector('.cast-card-avatar').getBoundingClientRect();
    const charRect = cameoCard.querySelector('.cast-card-character').getBoundingClientRect();
    const uncreditedRect = cameoCard.querySelector('.cast-card-uncredited').getBoundingClientRect();
    return {
      castGap: measureGap(castSec),
      cameoGap: measureGap(cameoSec),
      uncreditedBelowAvatar: uncreditedRect.top > avatarRect.bottom,
      uncreditedBelowCharacter: uncreditedRect.top >= charRect.bottom - 1
    };
  })()`);
  assert.ok(castCameoLayout.castGap >= 6 && castCameoLayout.castGap <= 24, `CastCarousel title-to-avatar gap must stay compact (got ${castCameoLayout.castGap}px)`);
  assert.ok(castCameoLayout.cameoGap >= 6 && castCameoLayout.cameoGap <= 24, `CameoCarousel title-to-avatar gap must stay compact (got ${castCameoLayout.cameoGap}px)`);
  assert.ok(Math.abs(castCameoLayout.castGap - castCameoLayout.cameoGap) <= 1, `CastCarousel and CameoCarousel must share identical top alignment (${castCameoLayout.castGap}px vs ${castCameoLayout.cameoGap}px)`);
  assert.equal(castCameoLayout.uncreditedBelowAvatar, true, 'Cameo uncredited note must render below the avatar');
  assert.equal(castCameoLayout.uncreditedBelowCharacter, true, 'Cameo uncredited note must render below the character caption');
  await evaluate('window.savedEpisodeDetailRoot = document.querySelector(".episode-detail-page"); undefined');
  const episodeCallsBeforeSwitch = await evaluate('window.episodeDetailEdgeStats.episodeCalls.length');
  await evaluate('window.switchEpisodeDetailLanguage("en")');
  await until('document.querySelector(".episode-detail-page h1")?.textContent === "Episode Detail EN"', 'Language switch on TVSeriesEpisodeDetail must load and translate live');
  assert.equal(await evaluate('window.savedEpisodeDetailRoot.isConnected && !document.querySelector(".cameos-loading-screen")'), true, 'Language switch must keep TVSeriesEpisodeDetail mounted without LoadingScreen');
  assert.equal(await evaluate('window.episodeDetailEdgeStats.episodeCalls.length'), episodeCallsBeforeSwitch + 1, 'Language switch must request en-US episode details via repository');
  assert.equal(await evaluate('window.episodeDetailEdgeStats.episodeCalls.at(-1)?.language'), 'en-US');
  assert.ok((await evaluate('document.querySelector(".media-overview-card")?.textContent || ""')).includes('Season 3 • Episode 16'), 'MediaOverview episode badge must translate live to EN');
  assert.ok((await evaluate('document.querySelector(".media-overview-card .media-overview-rating-badge.is-tmdb")?.textContent || ""')).includes('/10'), 'MediaOverview TMDb episode rating pill must show /10 scale');
  assert.ok((await evaluate('document.querySelector(".media-overview-card .media-overview-rating-badge.is-tmdb")?.textContent || ""')).includes('42 votes'), 'MediaOverview TMDb episode rating pill must display and translate votes live to EN');
  assert.equal(await evaluate('Boolean(document.querySelector(".media-overview-card .media-overview-rating-badge.is-cameos"))'), false, 'MediaOverview episode must not display community ratings');
  assert.equal((await evaluate('document.querySelector(".media-detail-card")?.textContent || ""')).includes('42 votes'), false, 'MediaDetail episode sheet must no longer duplicate rating row');
  await evaluate('window.switchEpisodeDetailLanguage("it")');
  await until('document.querySelector(".episode-detail-page h1")?.textContent === "Episodio Dettaglio IT"', 'Restoring Italian language updates TVSeriesEpisodeDetail immediately');
  await evaluate('window.restoreEpisodeDetailEdge()');
  await evaluate('window.mountEpisodeDetailEdge("not-found")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata")', 'True missing episode must display generic PageNotFound');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'True not-found episode must not show error alert or retry button');
  await evaluate('window.restoreEpisodeDetailEdge()');
  await evaluate('window.mountEpisodeDetailEdge("ok", "/series/888/season/abc/episode/1")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata") && !document.querySelector(".cameos-loading-screen")', 'Malformed non-numeric episode route must show PageNotFound instead of infinite LoadingScreen');
  assert.equal(await evaluate('window.episodeDetailEdgeStats.episodeCalls.length'), 0, 'Malformed non-numeric episode route must make zero repository calls');
  await evaluate('window.restoreEpisodeDetailEdge()');
  console.log('PASS TVSeriesEpisodeDetail.jsx error/retry recovery, CrewCredits, per-language live switch, not-found and malformed route guard');

  await viewport(1280);
  await evaluate('window.mountPersonDetailEdge("error")');
  await until('Boolean(document.querySelector(".page-not-found [role=alert]")) && [...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Riprova")', 'PersonDetail network error must render PageNotFound alert with Retry button');
  assert.ok(!(await evaluate('document.body.textContent')).includes('Pagina non trovata'), 'PersonDetail network error must not masquerade as 404');
  await evaluate('window.setPersonDetailMode("ok"); [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Riprova").click()');
  await until('document.querySelector(".actor-header-name")?.textContent === "Stan Producer" && !document.querySelector(".cameos-loading-screen")', 'Clicking Retry on PersonDetail must recover the page without blocking on career posters');
  assert.equal(await evaluate('window.personDetailEdgeStats.calls.at(-1)?.force'), true, 'PersonDetail Retry must forward force:true');
  assert.equal(await evaluate('document.querySelectorAll(".actor-header-pills .badge.bg-warning > span > span").length <= 1'), true, 'PersonHeader must mount only a single CountUp instance');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".actor-header-alias-pill"), el => el.textContent.trim())'),
    ['Stan P.', 'The Producer'],
    'PersonHeader must deduplicate identical TMDB aliases'
  );
  assert.equal(await evaluate('document.querySelector(".actor-header-pills .badge.bg-success")?.textContent.trim()'), 'Produzione', 'Production department must localize to IT');
  assert.ok((await evaluate('document.querySelector(".actor-header-portrait img")?.getAttribute("src") || ""')).includes('/h632/'), 'PersonHeader portrait must use h632 resolution');
  assert.ok((await evaluate('document.querySelector(".actor-header-portrait img")?.getAttribute("srcset") || ""')).includes('185w'), 'PersonHeader portrait must include responsive srcset');
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll(".actor-cameos .media-card-title"), el => el.textContent.trim())'),
    ['Film Cameo IT'],
    'PersonCameos must render Option 1A in-memory career cameos with 0 extra fetches'
  );
  assert.deepEqual(
    await evaluate('Array.from(document.querySelector(".actor-filmography")?.querySelectorAll(".media-card-title") || [], el => el.textContent.trim())'),
    ['Film Protagonista IT'],
    'Acting PersonFilmography must exclude career cameos'
  );
  assert.equal(await evaluate('Boolean(document.querySelector(".actor-biography-toggle")?.getAttribute("aria-controls"))'), true, 'PersonBiography toggle must wire aria-controls');
  await evaluate('window.savedPersonDetailRoot = document.querySelector(".actor-detail-page"); document.querySelector(".actor-biography-toggle").click()');
  await until('document.querySelector(".actor-biography-toggle")?.getAttribute("aria-expanded") === "true"', 'PersonBiography must expand');
  const personCallsBeforeLang = await evaluate('window.personDetailEdgeStats.calls.length');
  await evaluate('window.switchPersonDetailLanguage("en")');
  await until('document.querySelector(".actor-cameos .media-card-title")?.textContent === "Cameo Movie EN"', 'Language switch on PersonDetail must translate live');
  assert.equal(await evaluate('window.savedPersonDetailRoot.isConnected && !document.querySelector(".cameos-loading-screen")'), true, 'Language switch must keep PersonDetail mounted without LoadingScreen');
  assert.equal(await evaluate('document.querySelector(".actor-biography-toggle")?.getAttribute("aria-expanded")'), 'true', 'Expanded biography state must survive live language switch');
  assert.equal(await evaluate('document.querySelector(".actor-header-pills .badge.bg-success")?.textContent.trim()'), 'Production', 'Department badge must translate live to EN');
  assert.equal(await evaluate('document.querySelector(".actor-header-alias-label")?.textContent.trim()'), 'Also known as:', 'EN Also known as label must not contain typo');
  assert.equal(await evaluate('window.personDetailEdgeStats.calls.length'), personCallsBeforeLang + 1, 'Language switch must trigger 1 en-US repository call');
  assert.equal(await evaluate('window.personDetailEdgeStats.calls.at(-1)?.language'), 'en-US');
  assert.equal(await evaluate('window.personDetailEdgeStats.consoleErrors.length'), 0, 'PersonDetail must emit zero console errors or key warnings');
  await evaluate('window.restorePersonDetailEdge()');
  await evaluate('window.mountPersonDetailEdge("not-found")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata")', 'True missing person must render 404 PageNotFound');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'True not-found person must not display error alert or retry');
  await evaluate('window.restorePersonDetailEdge()');
  await evaluate('window.mountPersonDetailEdge("ok", "/person/abc")');
  await until('Boolean(document.querySelector(".page-not-found")) && document.body.textContent.includes("Pagina non trovata") && !document.querySelector(".cameos-loading-screen")', 'Malformed /person/abc route must render PageNotFound immediately');
  assert.equal(await evaluate('window.personDetailEdgeStats.calls.length'), 0, 'Malformed /person/abc route must make zero repository calls');
  await evaluate('window.restorePersonDetailEdge()');
  await evaluate('window.mountPersonDetailEdge("ok", "/actor/0")');
  await until('Boolean(document.querySelector(".page-not-found")) && !document.querySelector(".cameos-loading-screen")', 'Malformed /actor/0 route must render PageNotFound immediately');
  assert.equal(await evaluate('window.personDetailEdgeStats.calls.length'), 0, 'Malformed /actor/0 route must make zero repository calls');
  await evaluate('window.restorePersonDetailEdge()');
  console.log('PASS PersonDetail.jsx Option 1A cameos, error/retry force:true, hero-only h632 preload, live language switch without unmount, deduplicated aliases and malformed route guards');

  for (const kind of ['movie','tv']) {
    await evaluate('window.mountCategory('+JSON.stringify(kind)+')');
    await until('Boolean(document.querySelector(".media-category-page [role=alert]")) && !document.querySelector(".cameos-loading-screen")','A failed category must leave its loading screen and offer a retry');
    assert.equal(await evaluate('document.querySelector(".media-category-scroll-container button").textContent.trim()'),'Riprova');
    await evaluate('window.recoverCategory(); document.querySelector(".media-category-scroll-container button").click()');
    await until('document.querySelector(".media-category-grid .media-card-title")?.textContent === "Recovered"','Retry must recover the actual category page');
    assert.equal(await evaluate('Boolean(document.querySelector(".media-category-page [role=alert]"))'),false);
    console.log('PASS '+kind+' category leaves failed loading and recovers with an explicit retry');
  }

  await viewport(1280);
  await evaluate('window.mountMovieCategoryEdge("error-initial")');
  await until('Boolean(document.querySelector(".media-category-page [role=alert]")) && !document.querySelector(".cameos-loading-screen")', 'MovieCategory initial error must display alert and Retry');
  await evaluate('window.setMovieCategoryMode("ok"); document.querySelector(".media-category-scroll-container button").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 1 && document.querySelector(".media-category-grid .media-card-title")?.textContent === "Film 1 IT"', 'MovieCategory Retry must recover page 1');
  assert.equal(await evaluate('window.movieCategoryEdgeStats.calls.at(-1)?.force'), true, 'MovieCategory initial Retry must pass force:true');
  assert.ok((await evaluate('document.querySelector(".count-pill")?.textContent || ""')).includes('1 Film'), 'MediaCategoryLayout must derive localized countLabel internally');
  await evaluate('document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 2', 'Load More must append page 2');
  const categoryCallsBeforeSwitch = await evaluate('window.movieCategoryEdgeStats.calls.length');
  await evaluate('window.switchMovieCategoryLanguage("en")');
  await until('document.querySelector(".category-title")?.textContent === "Action & Adrenaline" && Array.from(document.querySelectorAll(".media-category-grid .media-card-title"), el => el.textContent).join("|") === "Movie 1 EN"', 'Language switch on MovieCategory must reload clean page 1 in en-US');
  assert.equal(await evaluate('window.movieCategoryEdgeStats.calls.length'), categoryCallsBeforeSwitch + 1, 'Language switch on MovieCategory must request single page 1 in en-US via repository');
  assert.equal(await evaluate('window.movieCategoryEdgeStats.calls.at(-1)?.language'), 'en-US');
  assert.ok((await evaluate('document.querySelector(".count-pill")?.textContent || ""')).includes('1 Film') === false && (await evaluate('document.querySelector(".count-pill")?.textContent || ""')).includes('1 Movies'), 'Derived countLabel must translate live to EN');
  await evaluate('window.switchMovieCategoryLanguage("it")');
  await until('document.querySelector(".category-title")?.textContent === "Azione & Adrenalina" && Array.from(document.querySelectorAll(".media-category-grid .media-card-title"), el => el.textContent).join("|") === "Film 1 IT"', 'Restoring Italian reloads MovieCategory page 1 in IT');
  await evaluate('document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 2', 'Load More in IT appends page 2 before testing page 3 failure');
  await evaluate('window.setMovieCategoryMode("error-page3"); document.querySelector(".load-more-btn").click()');
  await until('Boolean(document.querySelector(".media-category-page [role=alert]")) && document.querySelectorAll(".media-category-grid .media-card-title").length === 2', 'Append error must show role=alert while keeping existing grid items visible');
  assert.equal(await evaluate('document.querySelector(".load-more-btn")?.textContent.trim()'), 'Riprova', 'Load More button must switch to Retry label on append error');
  await evaluate('window.setMovieCategoryMode("ok"); document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 3 && !document.querySelector(".media-category-page [role=alert]")', 'Retrying failed append must recover page 3 and clear alert');
  // Regression BUG-1: switching language while an append error is active must still reload cleanly in the new language
  await evaluate('window.switchMovieCategoryLanguage("en")');
  await until('Array.from(document.querySelectorAll(".media-category-grid .media-card-title"), el => el.textContent).join("|") === "Movie 1 EN"', 'Reset to EN page 1');
  await evaluate('document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 2', 'EN page 2 loaded');
  await evaluate('window.setMovieCategoryMode("error-page3"); document.querySelector(".load-more-btn").click()');
  await until('Boolean(document.querySelector(".media-category-page [role=alert]"))', 'EN page 3 append error active');
  await evaluate('window.setMovieCategoryMode("ok"); window.switchMovieCategoryLanguage("it")');
  await until('!document.querySelector(".media-category-page [role=alert]") && Array.from(document.querySelectorAll(".media-category-grid .media-card-title"), el => el.textContent).join("|") === "Film 1 IT"', 'Language switch after append error must cleanly reload IT without mixing languages');
  await evaluate('window.restoreMovieCategoryEdge()');
  await evaluate('window.mountMovieCategoryEdge("empty-page1")');
  await until('Boolean(document.querySelector(".load-more-btn")) && document.querySelectorAll(".media-category-grid .media-card-title").length === 0', 'Empty page 1 with hasMore=true must still expose Load More CTA');
  await evaluate('document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 1 && document.querySelector(".media-category-grid .media-card-title")?.textContent === "Film 2 IT"', 'Load More from empty filtered page 1 must load page 2');
  await evaluate('window.restoreMovieCategoryEdge()');
  await evaluate('window.mountMovieCategoryEdge("ok", "/movies/category/not-a-category")');
  await until('Boolean(document.querySelector(".page-not-found")) && !document.querySelector(".cameos-loading-screen")', 'Unknown movie category slug must immediately render PageNotFound');
  assert.equal(await evaluate('window.movieCategoryEdgeStats.calls.length'), 0, 'Unknown movie category slug must trigger zero repository requests');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'Unknown movie category slug must not render an error alert');
  await evaluate('window.restoreMovieCategoryEdge()');
  console.log('PASS MovieCategory.jsx force retry, per-language live switch preserving pages, visible append error recovery, empty-page hasMore CTA and invalid category guard');

  await viewport(1280);
  await evaluate('window.mountSeriesCategoryEdge("error-initial")');
  await until('Boolean(document.querySelector(".media-category-page [role=alert]")) && !document.querySelector(".cameos-loading-screen")', 'TVSeriesCategory initial error must display alert and Retry');
  await evaluate('window.setSeriesCategoryMode("ok"); document.querySelector(".media-category-scroll-container button").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 1 && document.querySelector(".media-category-grid .media-card-title")?.textContent === "Serie 1 IT"', 'TVSeriesCategory Retry must recover page 1');
  assert.equal(await evaluate('window.seriesCategoryEdgeStats.calls.at(-1)?.force'), true, 'TVSeriesCategory initial Retry must pass force:true');
  assert.ok((await evaluate('document.querySelector(".count-pill")?.textContent || ""')).includes('1 Serie TV'), 'MediaCategoryLayout must derive localized TV countLabel internally');
  await evaluate('document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 2', 'TVSeriesCategory Load More must append page 2');
  const seriesCategoryCallsBeforeSwitch = await evaluate('window.seriesCategoryEdgeStats.calls.length');
  await evaluate('window.switchSeriesCategoryLanguage("en")');
  await until('document.querySelector(".category-title")?.textContent === "Most Acclaimed Drama Series" && Array.from(document.querySelectorAll(".media-category-grid .media-card-title"), el => el.textContent).join("|") === "Series 1 EN"', 'Language switch on TVSeriesCategory must reload clean page 1 in en-US');
  assert.equal(await evaluate('window.seriesCategoryEdgeStats.calls.length'), seriesCategoryCallsBeforeSwitch + 1, 'Language switch on TVSeriesCategory must request single page 1 in en-US via repository');
  assert.equal(await evaluate('window.seriesCategoryEdgeStats.calls.at(-1)?.language'), 'en-US');
  assert.ok((await evaluate('document.querySelector(".count-pill")?.textContent || ""')).includes('1 TV Series'), 'Derived TV countLabel must translate live to EN');
  await evaluate('window.switchSeriesCategoryLanguage("it")');
  await until('document.querySelector(".category-title")?.textContent === "Serie Drammatiche Più Acclamate" && Array.from(document.querySelectorAll(".media-category-grid .media-card-title"), el => el.textContent).join("|") === "Serie 1 IT"', 'Restoring Italian reloads TVSeriesCategory page 1 in IT');
  await evaluate('document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 2', 'TVSeriesCategory Load More in IT appends page 2 before testing page 3 failure');
  await evaluate('window.setSeriesCategoryMode("error-page3"); document.querySelector(".load-more-btn").click()');
  await until('Boolean(document.querySelector(".media-category-page [role=alert]")) && document.querySelectorAll(".media-category-grid .media-card-title").length === 2', 'TVSeriesCategory append error must show role=alert while keeping existing grid items visible');
  assert.equal(await evaluate('document.querySelector(".load-more-btn")?.textContent.trim()'), 'Riprova', 'TVSeriesCategory Load More button must switch to Retry label on append error');
  await evaluate('window.setSeriesCategoryMode("ok"); document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 3 && !document.querySelector(".media-category-page [role=alert]")', 'Retrying failed TVSeriesCategory append must recover page 3 and clear alert');
  await evaluate('window.restoreSeriesCategoryEdge()');
  await evaluate('window.mountSeriesCategoryEdge("empty-page1")');
  await until('Boolean(document.querySelector(".load-more-btn")) && document.querySelectorAll(".media-category-grid .media-card-title").length === 0', 'Empty TVSeriesCategory page 1 with hasMore=true must still expose Load More CTA');
  await evaluate('document.querySelector(".load-more-btn").click()');
  await until('document.querySelectorAll(".media-category-grid .media-card-title").length === 1 && document.querySelector(".media-category-grid .media-card-title")?.textContent === "Serie 2 IT"', 'Load More from empty filtered TVSeriesCategory page 1 must load page 2');
  await evaluate('window.restoreSeriesCategoryEdge()');
  await evaluate('window.mountSeriesCategoryEdge("ok", "/series/category/action")');
  await until('Boolean(document.querySelector(".page-not-found")) && !document.querySelector(".cameos-loading-screen")', 'Unknown or movie-only series category slug must immediately render PageNotFound');
  assert.equal(await evaluate('window.seriesCategoryEdgeStats.calls.length'), 0, 'Unknown series category slug must trigger zero repository requests');
  assert.equal(await evaluate('Boolean(document.querySelector("[role=alert]"))'), false, 'Unknown series category slug must not render an error alert');
  await evaluate('window.restoreSeriesCategoryEdge()');
  console.log('PASS TVSeriesCategory.jsx force retry, per-language live switch preserving pages, visible append error recovery, empty-page hasMore CTA and invalid category guard');

  await evaluate('window.mountSearchEdge("ok", "/Cameos/search")');
  await until('Boolean(document.querySelector(".search-page")) && !document.querySelector(".cameos-loading-screen")', 'Blank Search route must render prompt immediately without LoadingScreen');
  assert.equal(await evaluate('window.searchEdgeStats.calls.length'), 0, 'Blank Search route must trigger zero repository calls');
  assert.equal(await evaluate('Boolean(document.querySelector(".search-page-query"))'), false, 'Blank Search route must omit empty query paragraph');
  await evaluate('window.restoreSearchEdge()');

  await evaluate('window.mountSearchEdge("ok", "/Cameos/search?q=dram&filter=all")');
  await until('Boolean(document.querySelector("section:has(h2[title=\\"Film\\"]) .media-card-title")) && Boolean(document.querySelector("section:has(h2[title=\\"Attori\\"]) .cast-card-name"))', 'Search must render localized movie and actor carousels');
  assert.equal(await evaluate('document.querySelectorAll(".search-page section section").length'), 0, 'Search must not render nested <section> landmarks');
  assert.equal(await evaluate('document.querySelectorAll("section:has(h2[title=\\"Serie TV\\"])").length'), 0, 'Empty sections with hasMore=false must not render empty <section> boxes');
  await evaluate('window.searchEdgeVm.searchMedia("movie", { append: true })');
  await until('document.querySelectorAll("section:has(h2[title=\\"Film\\"]) .media-card-title").length === 24', 'Movie search loadMore must append page 2');
  const searchCallsBeforeLang = await evaluate('window.searchEdgeStats.calls.length');
  await evaluate('window.switchSearchEdgeLanguage("en")');
  await until('Boolean(document.querySelector("section:has(h2[title=\\"Movies\\"]) .media-card-title")) && Boolean(document.querySelector("section:has(h2[title=\\"Actors\\"])"))', 'Language switch on Search must reload results in the new language');
  assert.ok((await evaluate('window.searchEdgeStats.calls.length')) > searchCallsBeforeLang, 'Language switch on Search must request en-US from repositories');
  assert.equal(await evaluate('document.querySelector("section:has(h2[title=\\"Movies\\"]) .media-card-title")?.textContent'), 'Movie P1-1 EN', 'Movie cards must update to EN on Search');
  await evaluate('window.searchEdgeVm.searchMedia("movie", { append: true })');
  await until('document.querySelectorAll("section:has(h2[title=\\"Movies\\"]) .media-card-title").length === 24', 'Movie search loadMore in EN must append page 2');
  const searchCallsAfterEn = await evaluate('window.searchEdgeStats.calls.length');
  await evaluate('window.navigateSearchEdge("/Cameos/movie/101")');
  await until('Boolean(document.querySelector("#search-edge-detail"))', 'Navigating away from Search unmounts the page');
  await evaluate('window.navigateSearchEdge(-1)');
  await until('document.querySelectorAll("section:has(h2[title=\\"Movies\\"]) .media-card-title").length === 24 && !document.querySelector(".cameos-loading-screen")', 'Returning to Search must restore shared ViewModel state immediately with all pages preserved');
  assert.equal(await evaluate('window.searchEdgeStats.calls.length'), searchCallsAfterEn, 'Returning from a detail page to the same Search in the same language must trigger zero extra repository calls');
  assert.equal(await evaluate('window.searchEdgeStats.consoleErrors.length'), 0, 'Search rendering must emit zero console errors or PropTypes warnings');
  await evaluate('window.restoreSearchEdge()');

  await evaluate('window.mountSearchEdge("title-error", "/Cameos/search?q=nolan&filter=title")');
  await until('Boolean(document.querySelector(".search-page [role=alert]"))', 'Search failure must display alert with Retry');
  assert.equal(await evaluate('window.searchEdgeStats.consoleErrors.filter((m) => /Warning:|PropTypes|React/i.test(m)).length'), 0, 'Search error must not trigger React or PropTypes warnings');
  assert.equal(await evaluate('document.querySelectorAll(".search-page section").length'), 0, 'Search error must not leave an empty <section> in DOM');
  const searchCallsBeforeRetry = await evaluate('window.searchEdgeStats.calls.length');
  await evaluate('window.setSearchEdgeMode("ok"); document.querySelector(".search-page [role=alert] button").click()');
  await until('!document.querySelector(".search-page [role=alert]") && document.querySelectorAll("section:has(h2[title=\\"Film\\"]) .media-card-title").length === 12', 'Search Retry must recover failed title section');
  assert.ok((await evaluate('window.searchEdgeStats.calls.length')) > searchCallsBeforeRetry, 'Search Retry must re-invoke repositories');
  assert.equal(await evaluate('window.searchEdgeStats.calls.at(-1)?.force'), undefined, 'Search Retry must not forward unused force to repositories');
  await evaluate('window.setCameosOffline(true)');
  try {
    await until('Boolean(document.querySelector(".search-page .alert-warning[role=status]"))', 'Going offline on Search must display offline notice banner via NetworkContext');
  } finally {
    await evaluate('window.setCameosOffline(null)');
  }
  await evaluate('window.restoreSearchEdge()');

  await evaluate('window.mountSearchEdge("empty-has-more", "/Cameos/search?q=nolan&filter=title")');
  await until('document.querySelector("section.media-carousel:has(h2[title=\\"Serie TV\\"]) button")?.textContent?.trim() === "Altri risultati"', 'Empty section with hasMore must render Altri risultati CTA');
  await evaluate('document.querySelector("section.media-carousel:has(h2[title=\\"Serie TV\\"]) button").click()');
  await until('document.querySelector("section:has(h2[title=\\"Serie TV\\"]) .media-card-title")?.textContent === "Serie Pagina 2"', 'Clicking Altri risultati must load next page and render carousel');
  await evaluate('window.restoreSearchEdge()');
  console.log('PASS Search.jsx shared ViewModel back-nav preservation, per-language live switch, error recovery, NetworkContext offline banner, retry without force and empty-section hasMore CTA');

  await evaluate('window.mountTranslatedCards()');
  await until('document.querySelector(".media-card-title")?.textContent === "Film italiano"','Cards must start with the active Italian language');
  await evaluate('window.changeCardLanguage("en")');
  await until('Array.from(document.querySelectorAll(".media-card-title"),element=>element.textContent).join("|") === "English film|English series"','Both cards must update their titles from the supplied localized fields');
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".media-card-poster img"),element=>element.alt)'),['English film','English series']);
  await evaluate('window.changeCardLanguage("it")');
  console.log('PASS movie and TV cards react to language changes using their supplied data');

  await viewport(1600);
  await evaluate('window.mountFilmography()');
  await until('document.querySelectorAll(".actor-filmography-item").length === 30','The full two-row filmography must mount');
  await sleep(100);
  await evaluate('document.querySelector(".actor-filmography .carousel-navigation button:last-child").click()');
  await until('(()=>{const track=document.querySelector(".actor-filmography-track");return track.scrollLeft >= track.scrollWidth-track.clientWidth-2;})()','Filmography navigation must reach the actual last column');
  console.log('PASS two-row filmography navigation reaches the last credit');

  await evaluate('window.mountSingleRowFilmography()');
  await until('document.querySelectorAll(".actor-filmography-track-single-row .actor-filmography-item").length === 6','Single-row creative filmography must mount');
  assert.equal(await evaluate('document.querySelectorAll(".actor-filmography").length'), 2, 'Empty filmography carousel must render nothing while acting and creative mount');
  assert.equal(await evaluate('document.querySelector(".actor-filmography-track .media-card-meta")?.textContent'), '2001', 'Acting TV filmography card must omit episode count');
  assert.equal(await evaluate('document.querySelectorAll(".actor-filmography h2")[1]?.textContent'), 'Regia e Sceneggiatura');
  assert.equal(await evaluate('document.querySelectorAll(".actor-filmography-track-single-row .media-card-meta")[0]?.textContent'), '2001 • 7 ep.');
  assert.equal(await evaluate('document.querySelectorAll(".actor-filmography-track-single-row .media-card-role")[0]?.textContent'), 'Regia');
  assert.equal(await evaluate('document.querySelectorAll(".actor-filmography-track-single-row .media-card-meta")[1]?.textContent'), '2008');
  assert.equal(await evaluate('document.querySelectorAll(".actor-filmography-track-single-row .media-card-role")[1]?.textContent'), 'Regia (5 ep.) / Sceneggiatura (13 ep.)');
  assert.equal(await evaluate('document.querySelectorAll(".actor-filmography-track-single-row .media-card-role")[2]?.textContent'), 'Regia / Sceneggiatura');
  assert.ok(await evaluate('(()=>{const items=[...document.querySelectorAll(".actor-filmography-track-single-row .actor-filmography-item")];const top=items[0].getBoundingClientRect().top;return items.every(el=>Math.abs(el.getBoundingClientRect().top-top)<=1);})()'), 'Single-row directing/writing carousel must place all cards on one horizontal row');
  console.log('PASS single-row directing/writing filmography layout, episode counts and role labels');

  await evaluate('window.mountTextFit()');
  await until('Boolean(document.querySelector("#fit-heading"))','Single-line heading must mount');
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#fit-heading")).whiteSpace'),'nowrap');
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#fit-heading")).textOverflow'),'ellipsis');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".carousel-heading p")).whiteSpace'),'nowrap');
  assert.ok(await evaluate('(()=>{const arrow=document.querySelector(".media-carousel-title-arrow").getBoundingClientRect();const link=document.querySelector(".media-carousel-title-link").getBoundingClientRect();return arrow.right <= link.right+1;})()'),'The navigation arrow must keep its space');
  console.log('PASS single-line CSS truncation keeps arrow space inside CarouselHeading');

  await viewport(393);
  await evaluate('document.body.style.overflow="auto"; window.mountProviders()');
  await until('document.querySelectorAll("#inline-providers .provider-category-group").length === 4','All provider categories render inline');
  assert.equal(await evaluate('document.querySelectorAll("#inline-providers .provider-pill").length'),5,'Typed provider IDs preserve distinct providers and merge free/ad-supported duplicates');
  assert.deepEqual(await evaluate('[...document.querySelectorAll("#inline-providers .provider-name")].map(el=>el.textContent)'),
    ['Provider One','Provider One','Amazon Video Store','Provider One','Provider One']);
  const openProviders = async () => {
    await evaluate('document.querySelector(".media-pref-platforms-btn").focus(); document.activeElement.click()');
    await until('Boolean(document.querySelector("dialog:modal"))','Provider dialog opens in the native top layer');
    assert.equal(await evaluate('document.body.style.overflow'),'hidden');
    assert.ok(await evaluate('document.querySelector("dialog").contains(document.activeElement)'),'Focus moves inside the dialog');
  };
  await openProviders();
  assert.equal(await evaluate('document.querySelectorAll("dialog:modal .provider-pill").length'),5,'Provider dialog renders the same five entries as the inline view');
  await evaluate('document.querySelector("dialog .provider-pill").click()');
  assert.ok(await evaluate('Boolean(document.querySelector("dialog:modal"))'),'Content clicks keep the modal open');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until('!document.querySelector("dialog")','Escape closes the dialog');
  assert.equal(await evaluate('document.body.style.overflow'),'auto');
  assert.ok(await evaluate('document.activeElement === document.querySelector(".media-pref-platforms-btn")'), 'Escape restores focus to the trigger');
  await openProviders();
  if (process.env.CATALOG_SCREENSHOTS) {
    await sleep(300);
    const shot = await send('Page.captureScreenshot',{format:'png'});
    await writeFile(join(tmpdir(),'cameos-providers-modal.png'),Buffer.from(shot.data,'base64'));
  }
  await evaluate('document.querySelector("dialog").click()');
  await until('!document.querySelector("dialog")','Backdrop click closes the modal');
  await openProviders();
  await evaluate('document.querySelectorAll(".media-pref-platforms-btn")[1].click()');
  await until('document.querySelectorAll("dialog:modal").length === 2','Multiple dialogs can share scroll locking');
  await evaluate('document.querySelector("dialog .media-icon-button").click()');
  await until('document.querySelectorAll("dialog:modal").length === 1','First dialog can close independently');
  assert.equal(await evaluate('document.body.style.overflow'),'hidden');
  await evaluate('window.unmountProviders()');
  await until('!document.querySelector("dialog")','Unmount removes open dialogs');
  assert.equal(await evaluate('document.body.style.overflow'),'auto');
  await evaluate('window.mountProviders(true)');
  await until('document.querySelector("#inline-providers")?.children.length === 0','Empty providers do not render an inline card');
  await openProviders();
  assert.equal(await evaluate('document.querySelectorAll("dialog .provider-pill").length'),0);
  assert.ok(await evaluate('document.querySelector(".media-providers-modal-body").textContent.trim().length > 0'),'Empty modal explains missing providers');
  await evaluate('document.querySelector("dialog .media-icon-button").click()');
  await until('!document.querySelector("dialog")','Close button closes the modal');
  await evaluate('document.body.style.removeProperty("overflow")');
  console.log('PASS provider categories, deduplication, empty state, modal focus, Escape, backdrop and scroll cleanup');

  for (const [index,fallback,expected] of [[1,'/Cameos/movies','/previous'],[0,'/Cameos/movies','/Cameos/movies'],[null,'/Cameos/series/42','/Cameos/series/42']]) {
    await evaluate('window.mountBackNavigation('+JSON.stringify(index)+','+JSON.stringify(fallback)+')');
    await until('document.querySelector("#go-back")?.textContent === "/detail"','Back navigation must mount at its detail route');
    await evaluate('document.querySelector("#go-back").click()');
    await until('document.querySelector("#go-back")?.textContent === '+JSON.stringify(expected),'Back navigation must use app history or its route fallback');
    await evaluate('window.restoreBackNavigation()');
  }
  console.log('PASS shared back navigation handles app history and direct-entry fallbacks');

  for (const origin of ['/Cameos/movie/42?credits=cast#cast', '/Cameos/series/7', '/Cameos/search/']) {
    await evaluate('window.mountSearchNavigation('+JSON.stringify(origin)+')');
    await until('document.querySelector("#search-location")?.textContent === '+JSON.stringify(origin),'Search navigation fixture mounts');
    for (const query of ['first', 'second', 'third']) {
      await evaluate('(()=>{const input=document.querySelector("input[name=q]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,'+JSON.stringify(query)+');input.dispatchEvent(new Event("input",{bubbles:true}));})()');
      await evaluate('document.querySelector("form[role=search]").requestSubmit()');
      await until('document.querySelector("#search-location").textContent.includes('+JSON.stringify('q='+query)+')','The submitted query reaches the search route');
    }
    await evaluate('window.searchForm = document.querySelector("form[role=search]"); document.querySelector(".navbar-search-filter-toggle").click()');
    await until('document.querySelectorAll(".navbar-search-filter .dropdown-item").length === 4', 'Search filters must open');
    await evaluate('document.querySelectorAll(".navbar-search-filter .dropdown-item")[2].click()');
    await until('document.querySelector("#search-location").textContent === "/Cameos/search?q=third&filter=actor"', 'Changing the filter submits the current input');
    assert.ok(await evaluate('window.searchForm === document.querySelector("form[role=search]")'), 'Filter changes keep the same form mounted');
    await evaluate('document.querySelector("#search-back").click()');
    const expected = origin.includes('/search') ? '/Cameos/movies' : origin;
    await until('document.querySelector("#search-location").textContent === '+JSON.stringify(expected),'Consecutive searches return directly to the full origin URL or direct-entry fallback');
    await evaluate('window.restoreSearchNavigation()');
  }
  console.log('PASS repeated navbar searches preserve the originating movie/series and direct-entry fallback');


  await mount(1000,{initial:20,hasMore:false});
  await until('!document.querySelector(".carousel-navigation button:last-child").disabled','Carousel navigation must finish its initial geometry before keyboard input');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await evaluate('document.querySelector(".carousel-navigation button:last-child").focus()');
  assert.ok(await evaluate('document.activeElement.matches(":focus-visible")'),'Keyboard focus must remain visible');
  assert.ok(await evaluate('getComputedStyle(document.activeElement).outlineStyle !== "none" && parseFloat(getComputedStyle(document.activeElement).outlineWidth) > 0'),'Keyboard focus must have a visible outline');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
  assert.ok(await evaluate('document.activeElement === document.querySelector(".carousel-navigation button:last-child")'),'Keyboard activation must preserve focus: '+JSON.stringify(await evaluate('({active:document.activeElement.outerHTML.slice(0,300),buttons:[...document.querySelectorAll(".carousel-navigation button")].map(button=>({disabled:button.disabled,html:button.outerHTML.slice(0,180)}))})')));
  const buttonPoint = await evaluate('(()=>{const rect=document.querySelector(".carousel-navigation button:last-child").getBoundingClientRect();return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};})()');
  await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...buttonPoint});
  assert.ok(await evaluate('document.querySelector(".carousel-navigation button:last-child").matches(":active")'),'Pointer press must use the native active state');
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...buttonPoint});
  assert.equal(await evaluate('document.querySelector(".carousel-navigation button:last-child").matches(":active")'),false,'Pointer release must clear active without JS attributes');
  console.log('PASS native carousel button states and visible keyboard focus');

  // StrictMode: TVSeasonSelection smooth scrolling updates button states via onScroll with zero 350ms timer
  await viewport(500);
  await evaluate('window.mountSeasonTimerFixture()');
  const seasonPrev = 'document.querySelector(".tv-season-selection-container > button:first-child")';
  const seasonNext = 'document.querySelector(".tv-season-selection-container > button:last-child")';
  await until(`${seasonNext} && !${seasonNext}.disabled`, 'Season navigation must have an enabled scroll button');
  await evaluate(`(() => {
    const originalSet = window.setTimeout;
    const counts = window.seasonTimerAudit = { scheduled350: 0 };
    window.setTimeout = (callback, delay, ...args) => {
      if (delay === 350) counts.scheduled350++;
      return originalSet(callback, delay, ...args);
    };
    window.restoreSeasonTimers = () => { window.setTimeout = originalSet; };
  })()`);
  try {
    await evaluate(`${seasonNext}.click()`);
    await until(`document.querySelector(".tv-season-selection-track").scrollLeft > 0 && !${seasonPrev}.disabled`,
      'Real smooth scroll must update season navigation buttons via onScroll without a 350ms timer');
    assert.deepEqual(await evaluate('window.seasonTimerAudit'), { scheduled350: 0 });
    await evaluate('window.unmountSeasonFixture()');
    await until('!document.querySelector(".tv-season-selection-container")', 'TVSeasonSelection must unmount cleanly');
  } finally {
    await evaluate('window.restoreSeasonTimers()');
  }
  console.log('PASS StrictMode: season scrolling updates buttons via onScroll with zero 350ms timers');

  // StrictMode: exercise the actual hook rather than duplicating its binding implementation.
  await evaluate('window.mountStrictModeLifecycleFixture()');
  await until('document.querySelector("#user-uid")?.textContent === "user_strict_1"', 'useViewModel evaluates prototype getter in StrictMode');
  const constructionCount = await evaluate('window.strictInstances.length');
  assert.equal(constructionCount, 2, 'StrictMode must exercise the lazy initializer twice');
  await evaluate('window.initialStrictVm = window.strictViewModel; window.rerenderStrictFixture()');
  await until('document.querySelector("#strict-label")?.textContent === "updated"', 'The mounted hook must handle a parent update');
  assert.equal(await evaluate('window.strictInstances.length'), constructionCount, 'Re-render must retain the instance');
  assert.ok(await evaluate('window.strictViewModel === window.initialStrictVm'));
  assert.equal(await evaluate('window.strictInstances.reduce((count, vm) => count + vm._listeners.size, 0)'), 1);
  await evaluate('document.querySelector("#trigger-set-state").click()');
  await until('document.querySelector("#user-loading")?.textContent === "true"', 'bound.setState updates original instance in StrictMode');
  await evaluate('window.unmountStrictFixture()');
  await until('!document.querySelector("#strict-lifecycle-fixture") && window.strictViewModel._listeners.size === 0',
    'Unmount must unsubscribe the hook');
  console.log('PASS StrictMode: actual hook retains its instance, updates React and cleans up subscriptions');

  // Mount the real provider; only Firebase and repository I/O are controlled by the fixture.
  await evaluate('window.mountAuthLifecycleFixture()');
  const authState = 'JSON.parse(document.querySelector("#auth-state").textContent)';
  await until('window.authMock.requests.reads.length === 2', 'StrictMode must replay the authentication effect');
  assert.equal(await evaluate('window.authMock.subscriberCount()'), 1);
  await evaluate('window.authMock.requests.reads[1].resolve({uid:"A", username:"current"})');
  await until(`${authState}.profile?.username === "current" && !${authState}.loading`, 'Current session must load');
  await evaluate('window.authMock.requests.reads[0].resolve(null)');
  await sleep(50);
  assert.equal(await evaluate('window.authMock.saves'), 0, 'Cleaned-up effect must not save a late missing profile');
  assert.equal(await evaluate(`${authState}.profile.username`), 'current');

  await evaluate('void (window.pendingProfileUpdate = window.updateAuthProfile({language:"en-US"}))');
  assert.equal(await evaluate('window.authMock.requests.updates.length'), 1);
  await evaluate('window.authMock.changeUser(null)');
  await until(`${authState}.uid === null && ${authState}.profile === null`, 'Logout must clear the displayed profile');
  await evaluate('window.authMock.changeUser("A")');
  await until('window.authMock.requests.reads.length === 3', 'Same-account login starts a new session');
  await evaluate('window.authMock.requests.reads[2].resolve({uid:"A", username:"new session"})');
  await until(`${authState}.profile?.username === "new session"`, 'New session must display its own profile');
  await evaluate('window.authMock.requests.updates[0].resolve({uid:"A", username:"stale update"}); window.pendingProfileUpdate');
  await sleep(50);
  assert.equal(await evaluate(`${authState}.profile.username`), 'new session', 'Same UID must not allow results from the previous session');

  await evaluate('void (window.pendingProfileUpdate = window.updateAuthProfile({username:"saved"}))');
  await evaluate('window.authMock.requests.updates[1].resolve({uid:"A", username:"saved"}); window.pendingProfileUpdate');
  await until(`${authState}.profile?.username === "saved"`, 'Current-session edits must still update React');
  await evaluate('window.pendingProfileUpdate = window.updateAuthProfile({username:"late"}); window.unmountAuthFixture()');
  await until('!document.querySelector("#auth-state") && window.authMock.subscriberCount() === 0', 'Unmount must detach Firebase subscription');
  await evaluate('window.authMock.requests.updates[2].resolve({uid:"A", username:"late"}); window.pendingProfileUpdate');
  console.log('PASS StrictMode: actual AuthProvider ignores obsolete effects/sessions and cleans up on unmount');

  // Season layout & preferences responsive checks:
  // Desktop (equidistant full-width season selector, frosted glass triangle square tiles spaced below trailer, no trailer label)
  // Tablet (equidistant full-width season selector, frosted glass stacked pills spaced below trailer, no trailer label)
  // Mobile (centered group with title + plain invisible-box icons + compact play-only 16:9 trailer card)
  for (const width of [1440, 1280, 768]) {
    const isDesktopViewport = width >= 992;
    await viewport(width);
    await evaluate('window.mountSeason(8, false, { seasonsCount: 12, withTrailer: true })');
    await until('document.querySelectorAll(".tv-episode-card").length === 8 && Boolean(document.querySelector(".tv-season-preferences-box")) && document.querySelectorAll(".tv-season-selection-track button").length === 12', `Season side preferences and selector must render at ${width}px`);
    await sleep(200);
    assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-preferences-panel"))'), false, 'Legacy horizontal season preferences box must not exist');
    assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-preferences-mobile"))'), false, `Mobile season icons must stay hidden at ${width}px`);
    assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-trailer-label"))'), false, `Desktop/tablet trailer box must omit season label at ${width}px`);
    const sideMetrics = await evaluate(`(() => {
      const title = document.querySelector('.tv-seasons-title').getBoundingClientRect();
      const selWrap = document.querySelector('.tv-season-selection-wrapper').getBoundingClientRect();
      const selCont = document.querySelector('.tv-season-selection-container').getBoundingClientRect();
      const epTitle = document.querySelector('.tv-episodes-container .tv-seasons-subtitle').getBoundingClientRect();
      const track = document.querySelector('.tv-season-selection-track');
      const area = document.querySelector('.tv-episodes-content-area').getBoundingClientRect();
      const firstCard = document.querySelector('.tv-episode-card').getBoundingClientRect();
      const boxEl = document.querySelector('.tv-season-preferences-box');
      const box = boxEl.getBoundingClientRect();
      const boxStyle = getComputedStyle(boxEl);
      const buttons = Array.from(boxEl.querySelectorAll('button')).map((el) => {
        const r = el.getBoundingClientRect();
        return {
          l: r.left, r: r.right, t: r.top, b: r.bottom,
          w: r.width, h: r.height, cx: r.left + r.width / 2,
          glass: el.classList.contains('media-pref-glass-btn'),
          hasBadge: Boolean(el.querySelector('.media-pref-icon-badge')),
          square: el.classList.contains('media-pref-square-btn'),
          topSlot: el.classList.contains('media-pref-square-btn--top'),
          label: el.textContent.trim()
        };
      });
      const trailer = document.querySelector('.tv-season-trailer-box').getBoundingClientRect();
      const section = document.querySelector('.tv-seasons-section').getBoundingClientRect();
      const col2Center = (area.right + section.right) / 2;
      const boxCenter = box.left + box.width / 2;
      const trailerCenter = trailer.left + trailer.width / 2;
      const areaCenter = area.left + area.width / 2;
      const selCenter = selCont.left + selCont.width / 2;
      return {
        gapAboveSel: selWrap.top - title.bottom,
        gapBelowSel: epTitle.top - selWrap.bottom,
        selCenteredDiff: Math.abs(selCenter - areaCenter),
        selLeftMargin: selCont.left - area.left,
        selRightMargin: area.right - selCont.right,
        selWidthRatio: selCont.width / area.width,
        trackScrollLeft: track.scrollLeft,
        toRight: box.left >= area.right - 1,
        trailerToPrefsGap: buttons[0].t - trailer.bottom,
        belowFirstCardTop: buttons[0].t > firstCard.top + 8,
        centeredDiff: Math.abs(boxCenter - col2Center),
        trailerAlignDiff: Math.abs(trailerCenter - boxCenter),
        borderWidth: boxStyle.borderTopWidth,
        bgColor: boxStyle.backgroundColor,
        hasBoxTitle: Boolean(boxEl.querySelector(':scope > span')),
        hasLikeControl: Boolean(boxEl.querySelector('.media-pref-like-btn')),
        labelSpans: boxEl.querySelectorAll('button span').length,
        isTriangleBar: Boolean(boxEl.querySelector('.media-preferences-bar--triangle')),
        buttons
      };
    })()`);
    assert.ok(sideMetrics.gapAboveSel >= 12 && sideMetrics.gapAboveSel <= 26, `TVSeasonSelection must detach cleanly below section title at ${width}px (gap ${sideMetrics.gapAboveSel})`);
    assert.ok(Math.abs(sideMetrics.gapAboveSel - sideMetrics.gapBelowSel) <= 2, `TVSeasonSelection must stay equidistant from section title and season heading at ${width}px (${sideMetrics.gapAboveSel} vs ${sideMetrics.gapBelowSel})`);
    assert.ok(sideMetrics.selCenteredDiff <= 2, `TVSeasonSelection must center relative to episode list at ${width}px (diff ${sideMetrics.selCenteredDiff})`);
    assert.ok(sideMetrics.selLeftMargin >= 16 && sideMetrics.selRightMargin >= 16, `TVSeasonSelection must keep left/right margins at ${width}px (${sideMetrics.selLeftMargin}/${sideMetrics.selRightMargin})`);
    assert.ok(Math.abs(sideMetrics.selLeftMargin - sideMetrics.selRightMargin) <= 3, `TVSeasonSelection left/right margins must stay symmetrical at ${width}px`);
    assert.ok(sideMetrics.selWidthRatio >= 0.85, `TVSeasonSelection must span full episode-list width minus margins at ${width}px (ratio ${sideMetrics.selWidthRatio})`);
    assert.equal(sideMetrics.trackScrollLeft, 0, `Season 1 must remain scrolled to start on initial mount at ${width}px`);
    assert.equal(sideMetrics.toRight, true, `Season preferences must sit to the right of episode list at ${width}px`);
    assert.ok(sideMetrics.trailerToPrefsGap >= (isDesktopViewport ? 44 : 32), `Season preferences must leave generous vertical gap below trailer at ${width}px (gap ${sideMetrics.trailerToPrefsGap})`);
    assert.equal(sideMetrics.belowFirstCardTop, true, `Season preferences must sit slightly lowered below the first episode card top at ${width}px`);
    assert.ok(sideMetrics.centeredDiff <= 20, `Season preferences must center in right column at ${width}px (diff ${sideMetrics.centeredDiff})`);
    assert.ok(sideMetrics.trailerAlignDiff <= 2, `Trailer box and season preferences must share the exact vertical center axis at ${width}px (diff ${sideMetrics.trailerAlignDiff})`);
    assert.equal(sideMetrics.borderWidth, '0px', 'Season preferences container must have no visible border');
    assert.equal(sideMetrics.bgColor, 'rgba(0, 0, 0, 0)', 'Season preferences container must be transparent');
    assert.equal(sideMetrics.hasBoxTitle, false, 'Season preferences box must not render a redundant season title');
    assert.equal(sideMetrics.hasLikeControl, false, 'Season preferences box must never render any like control');
    assert.equal(sideMetrics.labelSpans, 3, 'Side season preferences must render 3 button labels');
    for (const btn of sideMetrics.buttons) {
      assert.equal(btn.glass && btn.hasBadge, true, `Button "${btn.label}" must render frosted glass surface with icon badge at ${width}px`);
    }
    if (isDesktopViewport) {
      assert.equal(sideMetrics.isTriangleBar, true, 'Desktop season preferences must use triangle layout');
      const [favBtn, watchBtn, watchedBtn] = sideMetrics.buttons;
      assert.equal(favBtn.square && favBtn.topSlot && watchBtn.square && watchedBtn.square, true, 'Desktop triangle buttons must all use square tile classes with favorites on top');
      for (const btn of sideMetrics.buttons) {
        assert.ok(Math.abs(btn.w - btn.h) <= 1, `Desktop preference tile "${btn.label}" must be square (${btn.w}x${btn.h})`);
      }
      assert.ok(favBtn.b <= watchBtn.t + 1 && favBtn.b <= watchedBtn.t + 1, 'Favorites square tile must sit above Watchlist and Watched');
      assert.ok(Math.abs(watchBtn.t - watchedBtn.t) <= 1 && watchBtn.r < watchedBtn.l, 'Watchlist (left) and Watched (right) must share the bottom row');
      assert.ok(Math.abs(favBtn.cx - (watchBtn.l + watchedBtn.r) / 2) <= 2, 'Favorites tile must center horizontally above Watchlist and Watched');
    } else {
      assert.equal(sideMetrics.isTriangleBar, false, 'Tablet season preferences must remain vertically stacked pills');
    }
  }

  await viewport(375);
  await evaluate('window.mountSeason(8, false, { seasonsCount: 12, withTrailer: true })');
  await until('document.querySelectorAll(".tv-episode-card").length === 8 && Boolean(document.querySelector(".tv-season-preferences-mobile")) && Boolean(document.querySelector(".tv-season-trailer-mobile .media-trailer-trigger"))', 'Mobile season plain icons and compact 16:9 trailer card must render at 375px');
  assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-preferences-box"))'), false, 'Side season box must stay hidden on mobile');
  assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-trailer-mobile .media-trailer-mobile-pill"))'), false, 'Mobile season trailer must render thumbnail card instead of pill');
  assert.equal(await evaluate('Boolean(document.querySelector(".tv-season-trailer-mobile .media-trailer-cta-pill"))'), false, 'Mobile season trailer card must hide CTA text below the play circle');
  const mobileSeasonMetrics = await evaluate(`(() => {
    const section = document.querySelector('.tv-seasons-section').getBoundingClientRect();
    const group = document.querySelector('.tv-episodes-header-group').getBoundingClientRect();
    const dropdown = document.querySelector('.season-dropdown-pill').getBoundingClientRect();
    const title = document.querySelector('.tv-episodes-header-row .tv-seasons-subtitle').getBoundingClientRect();
    const mobilePrefs = document.querySelector('.tv-season-preferences-mobile').getBoundingClientRect();
    const trailer = document.querySelector('.tv-season-trailer-mobile .media-trailer-trigger').getBoundingClientRect();
    const iconButtons = Array.from(document.querySelectorAll('.tv-season-preferences-mobile button.media-pref-icon-btn--plain')).map((btn) => {
      const style = getComputedStyle(btn);
      const rect = btn.getBoundingClientRect();
      return {
        bg: style.backgroundColor,
        border: style.borderTopColor,
        shadow: style.boxShadow,
        w: rect.width,
        h: rect.height
      };
    });
    return {
      groupCenteredDiff: Math.abs((group.left + group.width / 2) - (section.left + section.width / 2)),
      metaAlignedDiff: Math.abs((title.left + title.width / 2) - (mobilePrefs.left + mobilePrefs.width / 2)),
      metaToTrailerGap: trailer.left - title.right,
      belowTitle: mobilePrefs.top >= title.bottom - 2,
      trailerBelowDropdown: trailer.top >= dropdown.bottom - 2,
      trailerHeight: trailer.height,
      trailerAspect: trailer.width / trailer.height,
      hasLikeControl: Boolean(document.querySelector('.tv-season-preferences-mobile .media-pref-like-btn')),
      buttons: iconButtons,
      labelSpans: document.querySelectorAll('.tv-season-preferences-mobile button span').length
    };
  })()`);
  assert.ok(mobileSeasonMetrics.groupCenteredDiff <= 2, `Mobile title+icons+trailer group must center relative to the page (diff ${mobileSeasonMetrics.groupCenteredDiff})`);
  assert.ok(mobileSeasonMetrics.metaAlignedDiff <= 2, `Mobile season title and preference icons must share the same center axis (diff ${mobileSeasonMetrics.metaAlignedDiff})`);
  assert.ok(mobileSeasonMetrics.metaToTrailerGap >= 20, `Mobile title+icons must keep clean gap before trailer box (gap ${mobileSeasonMetrics.metaToTrailerGap})`);
  assert.equal(mobileSeasonMetrics.belowTitle, true, 'Mobile season icons must sit below the episode list title');
  assert.equal(mobileSeasonMetrics.trailerBelowDropdown, true, 'Mobile trailer box must sit below season selector pill');
  assert.ok(mobileSeasonMetrics.trailerHeight <= 70, `Mobile trailer box must stay compact to fit existing vertical space (height ${mobileSeasonMetrics.trailerHeight})`);
  assert.ok(Math.abs(mobileSeasonMetrics.trailerAspect - 16 / 9) <= 0.12, `Mobile trailer box must keep 16:9 ratio (got ${mobileSeasonMetrics.trailerAspect})`);
  assert.equal(mobileSeasonMetrics.hasLikeControl, false, 'Mobile season preferences must not render any like icon');
  assert.equal(mobileSeasonMetrics.buttons.length, 3, 'Mobile season preferences must render 3 plain icon buttons');
  for (const btn of mobileSeasonMetrics.buttons) {
    assert.equal(btn.bg, 'rgba(0, 0, 0, 0)', 'Mobile season icon box background must be invisible');
    assert.equal(btn.border, 'rgba(0, 0, 0, 0)', 'Mobile season icon box border must be invisible');
    assert.equal(btn.shadow, 'none', 'Mobile season icon box must have no shadow');
    assert.ok(btn.w >= 36 && btn.h >= 36, `Mobile season icon button must preserve clickable hit-area (${btn.w}x${btn.h})`);
  }
  assert.equal(mobileSeasonMetrics.labelSpans, 0, 'Mobile season preferences must display icons only');
  console.log('PASS TVSeasonsSection equidistant selector, frosted glass desktop/tablet preferences without like, and centered compact mobile group');

  // Profile responsive layout (smooth reviews collapse + independent scroll, mixed media on all devices, mobile 2-row carousel, episode card & type icons)
  await viewport(1280, 680);
  await evaluate('window.mountProfileLayoutFixture()');
  await until('Boolean(document.querySelector(".profile-identity-banner")) && Boolean(document.querySelector(".profile-reviews-column")) && document.querySelectorAll(".media-card").length === 8', 'Profile must render desktop split layout with default Tutti filter (8 mixed cards)');
  await sleep(450); // Wait for iosPageEnter (380ms) translateY animation to finish before measuring vertical positions.
  try {
    const tabLabels = await evaluate('Array.from(document.querySelectorAll(".profile-tabs [role=tab]"), (el) => el.textContent.trim())');
    assert.deepEqual(tabLabels, ['Watchlist (8)', 'Preferiti (2)', 'Watched (2)'], 'Tutti counts the complete mixed lists');
    const initialOrderAndHref = await evaluate(`({
      hrefs: Array.from(document.querySelectorAll('.profile-collection-panel .media-card a.media-card-link'), (a) => a.getAttribute('href')),
      collectionHref: document.querySelector('.profile-collection-panel a[href*="/profile/collection/watchlist"]')?.getAttribute('href')
    })`);
    assert.deepEqual(initialOrderAndHref.hrefs, [
      '/Cameos/series/1418/season/3/episode/16',
      '/Cameos/movie/10',
      '/Cameos/series/20',
      '/Cameos/series/30/season/2',
      '/Cameos/movie/11',
      '/Cameos/movie/12',
      '/Cameos/series/21',
      '/Cameos/series/1396/season/5/episode/14'
    ], 'Initial Tutti watchlist must preserve exact mixed card order and detail routes');
    assert.equal(initialOrderAndHref.collectionHref, '/Cameos/profile/collection/watchlist', 'Tutti collection link must omit ?type=');

    const movieCardChecks = await evaluate(`(() => {
      const movieCard = Array.from(document.querySelectorAll('.media-card')).find((el) => el.querySelector('.media-card-type.bg-success'));
      return {
        hasCameoBadge: Boolean(movieCard?.querySelector('.bi-eye-fill')),
        hasRatingBadge: Boolean(movieCard?.querySelector('.bi-star-fill')),
        movieIcon: Boolean(movieCard?.querySelector('.media-card-type .bi-film'))
      };
    })()`);
    assert.equal(movieCardChecks.hasCameoBadge, false, 'Profile movie cards must not render the Cameo pill');
    assert.equal(movieCardChecks.hasRatingBadge, false, 'Profile movie cards must not render rating badges');
    assert.equal(movieCardChecks.movieIcon, true, 'Movie cards must display the film icon');

    for (const width of [1280, 820]) {
      await viewport(width, 680);
      await until('Boolean(document.querySelector(".profile-reviews-column"))', `Profile side reviews must be visible at ${width}px`);
      const profileVertSnapshot = `(() => {
        const banner = document.querySelector('.profile-identity-banner').getBoundingClientRect();
        const tabs = document.querySelector('.profile-tabs').getBoundingClientRect();
        const content = document.querySelector('.profile-collection-panel').getBoundingClientRect();
        const filterBox = document.querySelector('.profile-filter-box').getBoundingClientRect();
        const filterLabel = document.querySelector('.profile-filter-current-label');
        const filterTrigger = document.querySelector('.profile-filter-trigger').getBoundingClientRect();
        const friends = document.querySelector('.profile-identity-banner .profile-friends-stat').getBoundingClientRect();
        const dock = document.querySelector('.profile-controls-dock').getBoundingClientRect();
        const countEl = document.querySelector('.profile-friends-stat-count');
        const labelEl = document.querySelector('.profile-friends-stat-label');
        const main = document.querySelector('.profile-main-column');
        const reviewsCol = document.querySelector('.profile-reviews-column');
        const splitLayout = document.querySelector('.profile-split-layout');
        return {
          bannerTop: banner.top,
          tabsTop: tabs.top,
          contentTop: content.top,
          insideBanner: friends.left >= banner.left && friends.right <= banner.right,
          leftOfSeparator: friends.right <= dock.left + 1,
          twoLines: countEl.getBoundingClientRect().bottom <= labelEl.getBoundingClientRect().top + 2,
          countText: countEl.textContent.trim(),
          labelText: labelEl.textContent.trim(),
          countColor: getComputedStyle(countEl).color,
          filterSameRow: Math.abs((tabs.top + tabs.height / 2) - (filterBox.top + filterBox.height / 2)) <= 2,
          filterRightOfTabs: filterBox.left >= tabs.right - 1,
          filterLabelLeftOfTrigger: filterLabel.getBoundingClientRect().right <= filterTrigger.left + 1,
          filterLabelText: filterLabel.textContent.trim(),
          filterLabelColor: getComputedStyle(filterLabel).color,
          splitTransition: getComputedStyle(splitLayout).transitionProperty,
          docOverflow: document.documentElement.scrollHeight - document.documentElement.clientHeight,
          mainOverflow: main.scrollHeight > main.clientHeight,
          reviewsTop: reviewsCol.getBoundingClientRect().top
        };
      })()`;
      const beforeToggle = await evaluate(profileVertSnapshot);
      assert.equal(beforeToggle.insideBanner, true, `Friends stat must sit inside the profile card at ${width}px`);
      assert.equal(beforeToggle.leftOfSeparator, true, `Friends stat must sit to the left of the controls separator at ${width}px`);
      assert.equal(beforeToggle.twoLines, true, 'Friends stat must stack count on row 1 and label on row 2');
      assert.equal(beforeToggle.countText, '3');
      assert.equal(beforeToggle.labelText, 'Amici');
      assert.equal(beforeToggle.countColor, 'rgb(16, 185, 129)');
      assert.equal(beforeToggle.filterSameRow, true, `Media filter box must align inline with ProfileTabs at ${width}px`);
      assert.equal(beforeToggle.filterRightOfTabs, true, `Media filter box must sit right of ProfileTabs without overlap at ${width}px`);
      assert.equal(beforeToggle.filterLabelLeftOfTrigger, true, `Current filter label must sit to the left of filter pill at ${width}px`);
      assert.equal(beforeToggle.filterLabelText, 'Tutti', `Default preference filter choice must be Tutti at ${width}px`);
      assert.equal(beforeToggle.filterLabelColor, 'rgb(16, 185, 129)', 'Current filter label must use unified emerald success green');
      assert.ok(beforeToggle.splitTransition.includes('grid-template-columns'), 'Split layout must transition grid-template-columns smoothly');
      assert.ok(beforeToggle.docOverflow <= 1, `Split layout must keep outer document free of scrollbar at ${width}px (overflow ${beforeToggle.docOverflow})`);
      assert.equal(beforeToggle.mainOverflow, true, `Profile main column must scroll independently at ${width}px`);

      // Scrolling main profile column must keep side reviews completely fixed
      const scrollIsolation = await evaluate(`(() => {
        const main = document.querySelector('.profile-main-column');
        const reviews = document.querySelector('.profile-reviews-column');
        const topBefore = reviews.getBoundingClientRect().top;
        main.scrollTop = 140;
        const scrolled = main.scrollTop;
        const topAfter = reviews.getBoundingClientRect().top;
        main.scrollTop = 0;
        return { scrolled, delta: Math.abs(topAfter - topBefore) };
      })()`);
      assert.ok(scrollIsolation.scrolled > 0, `Main profile column must scroll at ${width}px`);
      assert.ok(scrollIsolation.delta <= 1, `Reviews panel must remain fixed while profile scrolls at ${width}px (delta ${scrollIsolation.delta})`);

      await evaluate('document.querySelector(".profile-reviews-collapse-btn").click()');
      await until('Boolean(document.querySelector(".profile-reviews-column.is-collapsed")) && Boolean(document.querySelector(".profile-reviews-expand-btn"))', `Collapsing reviews must transition side column to collapsed state at ${width}px`);
      await sleep(420); // Wait for 340ms smooth collapse transition to finish
      const afterCollapse = await evaluate(profileVertSnapshot);
      const collapsedMetrics = await evaluate('(() => { const layout = document.querySelector(".profile-split-layout").getBoundingClientRect(); const main = document.querySelector(".profile-main-column").getBoundingClientRect(); const rev = document.querySelector(".profile-reviews-column"); return { widthDiff: Math.abs(layout.width - main.width), revWidth: rev.getBoundingClientRect().width, ariaHidden: rev.getAttribute("aria-hidden") }; })()');
      assert.ok(collapsedMetrics.widthDiff <= 1, `Main profile column must expand full width when reviews collapse at ${width}px (diff ${collapsedMetrics.widthDiff})`);
      assert.ok(collapsedMetrics.revWidth <= 1, `Collapsed reviews column must shrink smoothly to 0px at ${width}px (got ${collapsedMetrics.revWidth})`);
      assert.equal(collapsedMetrics.ariaHidden, 'true', 'Collapsed reviews column must set aria-hidden=true');
      assert.ok(await evaluate('document.activeElement.matches(".profile-reviews-expand-btn")'), 'Collapse moves focus to the expand button');
      assert.ok(Math.abs(afterCollapse.bannerTop - beforeToggle.bannerTop) <= 1, `Profile banner must stay vertically fixed on collapse at ${width}px (${beforeToggle.bannerTop} -> ${afterCollapse.bannerTop})`);
      assert.ok(Math.abs(afterCollapse.tabsTop - beforeToggle.tabsTop) <= 1, `Profile tabs must stay vertically fixed on collapse at ${width}px (${beforeToggle.tabsTop} -> ${afterCollapse.tabsTop})`);
      assert.ok(Math.abs(afterCollapse.contentTop - beforeToggle.contentTop) <= 1, `Profile content must stay vertically fixed on collapse at ${width}px (${beforeToggle.contentTop} -> ${afterCollapse.contentTop})`);

      await evaluate('document.querySelector(".profile-reviews-expand-btn").click()');
      await until('!document.querySelector(".profile-reviews-column.is-collapsed")', `Clicking expand arrow must smoothly restore side reviews column at ${width}px`);
      await sleep(420);
      const afterExpand = await evaluate(profileVertSnapshot);
      assert.ok(Math.abs(afterExpand.bannerTop - beforeToggle.bannerTop) <= 1, `Profile banner must stay vertically fixed on expand at ${width}px`);
      assert.ok(Math.abs(afterExpand.tabsTop - beforeToggle.tabsTop) <= 1, `Profile tabs must stay vertically fixed on expand at ${width}px`);
      assert.ok(Math.abs(afterExpand.contentTop - beforeToggle.contentTop) <= 1, `Profile content must stay vertically fixed on expand at ${width}px`);
    }

    // ProfileTabs: Favorites uses heart icon, ProfileReviewsList reuses ProfileMediaFilter, shows episode series/subtitle/date/link, and switching tabs preserves scrollTop
    assert.equal(await evaluate('Boolean(document.querySelector("#profile-tab-favorites .bi-heart-fill"))'), true, 'Profile Favorites tab must use heart icon');
    assert.equal(await evaluate('Boolean(document.querySelector(".profile-reviews-header .profile-filter-trigger")) && !document.querySelector(".profile-reviews-panel select")'), true, 'ProfileReviewsList must reuse ProfileMediaFilter instead of native select');
    const reviewCardDetails = await evaluate(`(() => {
      const cards = [...document.querySelectorAll('.profile-review-card')];
      const epCard = cards.find((card) => card.textContent.includes('Breaking Bad'));
      const scrollStyle = getComputedStyle(document.querySelector('.profile-reviews-scroll-list'));
      return {
        hasSeriesTitle: Boolean(epCard),
        subtitle: epCard?.querySelector('.profile-review-card-subtitle')?.textContent?.trim(),
        date: epCard?.querySelector('.profile-review-card-date')?.textContent?.trim(),
        href: epCard?.querySelector('a.profile-review-card-link')?.getAttribute('href'),
        scrollPadTop: parseFloat(scrollStyle.paddingTop) || 0
      };
    })()`);
    assert.equal(reviewCardDetails.hasSeriesTitle, true, 'Episode review card must show parent series title');
    assert.equal(reviewCardDetails.subtitle, 'Stagione 5 - Episodio 14', 'Episode review card must show green Season - Episode subtitle');
    assert.equal(reviewCardDetails.date, '21/12/2026', 'Profile review card must show formatted review date');
    assert.equal(reviewCardDetails.href, '/Cameos/series/1396/season/5/episode/14', 'Profile review card must link to episode detail route');
    assert.ok(reviewCardDetails.scrollPadTop >= 4, `Profile reviews scroll list must keep top padding for hover lift (got ${reviewCardDetails.scrollPadTop}px)`);
    const tabScrollCheck = await evaluate(`(() => {
      const main = document.querySelector('.profile-main-column');
      main.scrollTop = 180;
      const before = main.scrollTop;
      document.querySelector('#profile-tab-favorites').click();
      return { before };
    })()`);
    await until('document.querySelector("#profile-tab-favorites")?.getAttribute("aria-selected") === "true"', 'Switching to Favorites tab must update aria-selected');
    const afterTabScroll = await evaluate('document.querySelector(".profile-main-column").scrollTop');
    assert.equal(afterTabScroll, tabScrollCheck.before, 'Switching tabs in ProfileTabs must not scroll main column upward');
    await evaluate('document.querySelector("#profile-tab-watchlist").click()');
    await until('document.querySelector("#profile-tab-watchlist")?.getAttribute("aria-selected") === "true"', 'Restoring Watchlist tab');
    await evaluate('document.querySelector(".profile-main-column").scrollTop = 0');

    // The preference and review menus share the same five options.
    await viewport(1280, 760);
    await evaluate('document.querySelector(".profile-tabs-toolbar .profile-filter-trigger").click()');
    await until('document.querySelectorAll(".profile-tabs-toolbar .profile-filter-item").length === 5', 'Preference filter must include Tutti');
    const filterOptionTexts = await evaluate('Array.from(document.querySelectorAll(".profile-tabs-toolbar .profile-filter-item"), el => el.textContent.trim())');
    assert.deepEqual(filterOptionTexts, ['Tutti', 'Film', 'Serie TV', 'Stagioni', 'Episodi']);
    await evaluate('document.querySelector(".profile-tabs-toolbar .profile-filter-trigger").click()');
    await until('document.querySelectorAll(".profile-tabs-toolbar .profile-filter-item").length === 0', 'Close preference filter dropdown before testing reviews filter');

    // Reviews filter dropdown keeps 'Tutti' (5 options)
    await evaluate('document.querySelector(".profile-reviews-header .profile-filter-trigger").click()');
    await until('document.querySelectorAll(".profile-reviews-header .profile-filter-item").length === 5', 'Reviews filter dropdown must keep Tutti (5 options)');
    await evaluate('document.querySelector(".profile-reviews-header .profile-filter-trigger").click()');

    const selectProfileFilter = async (label, container = '.profile-tabs-toolbar') => {
      await evaluate(`document.querySelector("${container} .profile-filter-trigger").click()`);
      await until(`document.querySelectorAll("${container} .profile-filter-item").length === 5`, 'Open filter for ' + label);
      await evaluate(`Array.from(document.querySelectorAll("${container} .profile-filter-item")).find(el => el.textContent.trim() === "${label}").click()`);
      await until(`!document.querySelector("${container} .profile-filter-item")`, 'Close filter after choosing ' + label);
    };
    await selectProfileFilter('Film');
    await until('document.querySelectorAll(".profile-collection-panel .media-card").length === 3', 'Film must show 3 movies');
    await selectProfileFilter('Serie TV');
    await until('document.querySelector(".profile-tabs-toolbar .profile-filter-current-label")?.textContent.trim() === "Serie TV" && document.querySelectorAll(".media-card").length === 2', 'Selecting Serie TV must show 2 series');
    assert.equal(await evaluate('Boolean(document.querySelector(".media-card-type .bi-tv"))'), true);

    await selectProfileFilter('Stagioni');
    await until('document.querySelector(".profile-tabs-toolbar .profile-filter-current-label")?.textContent.trim() === "Stagioni" && document.querySelectorAll(".media-card").length === 1', 'Selecting Stagioni must show 1 season');
    const seasonChecks = await evaluate('({ icon: Boolean(document.querySelector(".media-card-type--season .bi-layers")), bg: getComputedStyle(document.querySelector(".media-card-type--season")).backgroundColor, hasRating: Boolean(document.querySelector(".media-card .bi-star-fill")) })');
    assert.equal(seasonChecks.icon, true);
    assert.equal(seasonChecks.hasRating, false);

    await selectProfileFilter('Episodi');
    await until('document.querySelector(".profile-tabs-toolbar .profile-filter-current-label")?.textContent.trim() === "Episodi" && document.querySelectorAll(".media-card").length === 2', 'Selecting Episodi must filter cards and update green label');
    const epChecks = await evaluate(`(() => {
      const epCard = document.querySelector('.media-card--episode');
      const epTitle = epCard.querySelector('.media-card-episode-title');
      return {
        hasCameoBadge: Boolean(epCard.querySelector('.bi-eye-fill')),
        hasRatingBadge: Boolean(epCard.querySelector('.bi-star-fill')),
        seriesText: epCard.querySelector('.media-card-episode-series')?.textContent.trim(),
        singleLineClamped: Boolean(epTitle && epTitle.scrollWidth > epTitle.clientWidth && epTitle.getBoundingClientRect().height <= 24),
        metaText: epCard.querySelector('.media-card-meta')?.textContent.trim(),
        icon: Boolean(epCard.querySelector('.media-card-type--episode .bi-play-btn')),
        bg: getComputedStyle(epCard.querySelector('.media-card-type--episode')).backgroundColor
      };
    })()`);
    assert.equal(epChecks.hasCameoBadge, false, 'Profile episode cards must not render the Cameo pill');
    assert.equal(epChecks.hasRatingBadge, false, 'Profile episode cards must not render rating badges');
    assert.equal(epChecks.seriesText, 'The Big Bang Theory');
    assert.equal(epChecks.singleLineClamped, true, 'Long episode titles must clamp to a single line with ellipsis');
    assert.equal(epChecks.metaText, 'Stagione 3 • Episodio 16');
    assert.equal(epChecks.icon, true);
    assert.notEqual(seasonChecks.bg, epChecks.bg, 'Season and episode badges must have distinct colors');

    const filteredTabs = await evaluate('Array.from(document.querySelectorAll(".profile-tabs [role=tab]"), (el) => el.textContent.trim())');
    assert.equal(filteredTabs[0], 'Watchlist (2)', 'Filter must apply to Watchlist count');
    assert.equal(filteredTabs[1], 'Preferiti (1)', 'Filter must apply to Preferiti count');
    assert.equal(filteredTabs[2], 'Watched (1)', 'Filter must apply to Watched count');

    // Language switch IT -> EN on Profile must NOT refetch user doc on Firestore or trigger duplicate updateUser write,
    // and must reload ONLY the active Episodi list (2 episodes + 2 parent series = 4 calls)
    const countsBeforeLangSwitch = await evaluate('({ ...window.__profileCounters })');
    await evaluate('Array.from(document.querySelectorAll(".profile-lang-option")).find((el) => el.textContent.includes("EN")).click()');
    await until(`document.querySelector(".profile-tabs-toolbar .profile-filter-current-label")?.textContent.trim() === "Episodes" && window.__profileCounters.mediaCalls === ${countsBeforeLangSwitch.mediaCalls + 4}`, 'Language switch must update filter label live to EN and reload active episode list in EN');
    await sleep(80);
    const countsAfterLangSwitch = await evaluate('({ ...window.__profileCounters })');
    assert.equal(countsAfterLangSwitch.getUser, countsBeforeLangSwitch.getUser, 'Language switch must not re-fetch user profile from Firestore');
    assert.equal(countsAfterLangSwitch.mediaCalls, countsBeforeLangSwitch.mediaCalls + 4, 'Language switch must reload only active filtered list (2 episodes + 2 parent series)');
    assert.equal(countsAfterLangSwitch.updateUser, 0, 'Profile must not trigger duplicate updateUser write');
    const enEpisodeCard = await evaluate(`(() => {
      const card = document.querySelector('.media-card--episode');
      return {
        title: card?.querySelector('.media-card-episode-title')?.textContent?.trim(),
        imgSrc: card?.querySelector('img')?.getAttribute('src')
      };
    })()`);
    assert.equal(enEpisodeCard.title, 'The Excelsior Acquisition', 'Language switch must render EN localized episode title');
    assert.ok(enEpisodeCard.imgSrc?.includes('id%3D%22en%22'), 'Language switch must render EN localized media artwork');
    // Restore IT for subsequent Italian label assertions and wait for IT reload before navigating
    await evaluate('Array.from(document.querySelectorAll(".profile-lang-option")).find((el) => el.textContent.includes("IT")).click()');
    await until(`document.querySelector(".profile-tabs-toolbar .profile-filter-current-label")?.textContent.trim() === "Episodi" && window.__profileCounters.mediaCalls === ${countsBeforeLangSwitch.mediaCalls + 8}`, 'Switching back to IT must update labels live and settle IT list');

    // Navigating from filtered Profile into ProfileMediaCategory must reuse shared User/ProfileMedia ViewModels (0 fetches) and inherit ?type=episode
    const countsBeforeCategory = await evaluate('({ ...window.__profileCounters })');
    await evaluate('document.querySelector(".profile-collection-panel a[href*=\\"/profile/collection/watchlist\\"]").click()');
    await until('Boolean(document.querySelector(".media-category-page")) && document.querySelectorAll(".media-category-grid .media-card").length === 2', 'ProfileMediaCategory must render MediaCategoryLayout pre-filtered to 2 episodes');
    const categoryMetrics = await evaluate(`(() => ({
      filterLabel: document.querySelector('.media-category-header-actions .profile-filter-current-label')?.textContent.trim(),
      countPill: document.querySelector('.count-pill')?.textContent.trim(),
      hasRatingBadge: Boolean(document.querySelector('.media-category-grid .bi-star-fill')),
      hasCameoBadge: Boolean(document.querySelector('.media-category-grid .bi-eye-fill')),
      counters: { ...window.__profileCounters }
    }))()`);
    assert.equal(categoryMetrics.filterLabel, 'Episodi', 'ProfileMediaCategory must inherit active filter from Profile');
    assert.equal(categoryMetrics.countPill, '2 Media', 'Count pill must reflect filtered item count');
    assert.equal(categoryMetrics.hasRatingBadge, false, 'ProfileMediaCategory cards must not render rating badges');
    assert.equal(categoryMetrics.hasCameoBadge, false, 'ProfileMediaCategory cards must not render cameo badges');
    assert.equal(categoryMetrics.counters.getUser, countsBeforeCategory.getUser, 'ProfileMediaCategory must reuse sharedUserVM with zero getUser calls');
    assert.equal(categoryMetrics.counters.mediaCalls, countsBeforeCategory.mediaCalls, 'ProfileMediaCategory must reuse hydrated lists with zero media detail calls');

    // Changing filter locally in ProfileMediaCategory affects only that page and does not persist after leaving
    await selectProfileFilter('Film', '.media-category-header-actions');
    await until('document.querySelectorAll(".media-category-grid .media-card").length === 3 && document.querySelector(".media-category-header-actions .profile-filter-current-label")?.textContent.trim() === "Film"', 'Local category filter must switch grid to 3 movies');
    await evaluate('document.querySelector(".media-category-page .back-btn").click()');
    await until('Boolean(document.querySelector(".profile-identity-banner")) && document.querySelector(".profile-tabs-toolbar .profile-filter-current-label")?.textContent.trim() === "Tutti" && document.querySelectorAll(".media-card").length === 8', 'Leaving ProfileMediaCategory must reset Profile back to default Tutti filter');

    // Invalid :collection slug in ProfileMediaCategory must show PageNotFound with 0 fetches
    await evaluate('window.mountProfileLayoutFixture({ initialEntry: "/Cameos/profile/collection/voted" })');
    await until('Boolean(document.querySelector(".page-not-found")) && !document.querySelector(".cameos-loading-screen")', 'Invalid profile collection slug must render PageNotFound');
    const invalidCollectionCounts = await evaluate('({ ...window.__profileCounters })');
    assert.equal(invalidCollectionCounts.getUser, 0, 'Invalid collection must trigger zero getUser calls');
    assert.equal(invalidCollectionCounts.mediaCalls, 0, 'Invalid collection must trigger zero media resolutions');

    // Guest session must trigger zero profile or media requests
    await evaluate('window.mountProfileLayoutFixture({ guest: true })');
    await until('Boolean(document.querySelector(".profile-guest-card")) || document.body.innerText.includes("Profilo Utente")', 'Guest session must render ProfileGuestCard');
    const guestCounts = await evaluate('({ ...window.__profileCounters })');
    assert.equal(guestCounts.getUser, 0, 'Guest session must trigger zero getUser calls');
    assert.equal(guestCounts.mediaCalls, 0, 'Guest session must trigger zero media calls');

    // Empty watchlist in Tutti -> counter 0, zero media calls, collection empty message in both Profile and ProfileMediaCategory
    await evaluate('window.mountProfileLayoutFixture({ watchlistOverride: [] })');
    await until('document.querySelector("#profile-tab-watchlist")?.textContent.includes("(0)") && document.body.innerText.includes("Nessun contenuto nella watchlist.")', 'Empty Tutti watchlist must show count 0 and collection empty message');
    assert.equal(await evaluate('window.__profileCounters.mediaCalls'), 0, 'Empty watchlist must trigger zero media calls');
    assert.equal(await evaluate('document.body.innerText.includes("Nessun contenuto trovato per il filtro selezionato.")'), false);
    await evaluate('window.mountProfileLayoutFixture({ initialEntry: "/Cameos/profile/collection/watchlist?type=unknown", watchlistOverride: [] })');
    await until('Boolean(document.querySelector(".media-category-page")) && document.body.innerText.includes("Nessun contenuto nella watchlist.")', 'Unknown ?type= must fall back to Tutti and show collection empty message for empty watchlist');
    assert.equal(await evaluate('document.querySelector(".media-category-header-actions .profile-filter-current-label")?.textContent.trim()'), 'Tutti');
    assert.equal(await evaluate('window.__profileCounters.mediaCalls'), 0);

    // Series-only list with Film filter -> count 0 + noFilteredMedia; returning to Tutti restores series
    await evaluate('window.mountProfileLayoutFixture({ watchlistOverride: [{ targetKey: "tv:20", id: "tv:20", mediaType: "tv", mediaId: 20, seasonNumber: null, episodeNumber: null }, { targetKey: "tv:21", id: "tv:21", mediaType: "tv", mediaId: 21, seasonNumber: null, episodeNumber: null }] })');
    await until('document.querySelectorAll(".profile-collection-panel .media-card").length === 2', 'Series-only watchlist must render 2 series in Tutti');
    await selectProfileFilter('Film');
    await until('document.querySelector("#profile-tab-watchlist")?.textContent.includes("(0)") && document.body.innerText.includes("Nessun contenuto trovato per il filtro selezionato.")', 'Filtering series-only list by Film must show count 0 and noFilteredMedia');
    await selectProfileFilter('Tutti');
    await until('document.querySelectorAll(".profile-collection-panel .media-card").length === 2', 'Returning to Tutti must restore the 2 series');

    // Delayed uncached filter in ProfileMediaCategory: header & filter stay mounted, role="status" spinner renders, no empty message, latest filter wins
    await evaluate('window.mountProfileLayoutFixture({ initialEntry: "/Cameos/profile/collection/watchlist?type=movie", delayedMediaTypes: ["season"] })');
    await until('document.querySelectorAll(".media-category-grid .media-card").length === 3', 'Category grid must load initial Film filter');
    await selectProfileFilter('Stagioni', '.media-category-header-actions');
    await until('Boolean(document.querySelector(".media-category-page [role=status]"))', 'Delayed uncached filter must show inline grid loading status without unmounting layout');
    const delayedGridState = await evaluate(`({
      hasHeader: Boolean(document.querySelector('.media-category-page .glass-header-fixed')),
      hasFilter: Boolean(document.querySelector('.media-category-header-actions .profile-filter-trigger')),
      hasLoadingScreen: Boolean(document.querySelector('.cameos-loading-screen')),
      hasEmptyText: document.body.innerText.includes('Nessun contenuto'),
      cardCount: document.querySelectorAll('.media-category-grid .media-card').length
    })`);
    assert.equal(delayedGridState.hasHeader, true, 'Header must stay mounted during grid filter load');
    assert.equal(delayedGridState.hasFilter, true, 'Filter control must stay mounted during grid filter load');
    assert.equal(delayedGridState.hasLoadingScreen, false, 'Grid filter switch must not unmount into full-screen LoadingScreen');
    assert.equal(delayedGridState.hasEmptyText, false, 'Grid filter switch must not flash empty message while loading');
    assert.equal(delayedGridState.cardCount, 0, 'Grid must not show cards from the previous filter while loading');
    await selectProfileFilter('Serie TV', '.media-category-header-actions');
    await until('document.querySelectorAll(".media-category-grid .media-card").length === 2 && document.querySelector(".media-category-header-actions .profile-filter-current-label")?.textContent.trim() === "Serie TV"', 'Latest filter choice must win immediately');
    await evaluate('window.resolveDelayedProfileMedia()');
    await sleep(60);
    assert.equal(await evaluate('document.querySelectorAll(".media-category-grid .media-card").length'), 2, 'Delayed previous filter response must not overwrite latest filter selection');
    assert.equal(await evaluate('document.querySelector(".media-category-header-actions .profile-filter-current-label")?.textContent.trim()'), 'Serie TV');

    // Remounting Profile must reset filter back to Tutti
    await evaluate('window.mountProfileLayoutFixture()');
    await until('document.querySelector(".profile-tabs-toolbar .profile-filter-current-label")?.textContent.trim() === "Tutti" && document.querySelectorAll(".media-card").length === 8', 'Re-entering Profile must reset media filter back to Tutti');

    await viewport(375, 812);
    await until('Boolean(document.querySelector(".profile-top-bar .profile-mobile-reviews-btn"))', 'Mobile profile layout must mount top-bar reviews CTA');
    const mobileProfileMetrics = await evaluate(`(() => {
      const backBtn = document.querySelector('.profile-top-bar .back-btn').getBoundingClientRect();
      const reviewsBtnEl = document.querySelector('.profile-top-bar .profile-mobile-reviews-btn');
      const reviewsBtn = reviewsBtnEl.getBoundingClientRect();
      const bannerReviews = document.querySelector('.profile-identity-banner .profile-mobile-reviews-btn');
      const avatar = document.querySelector('.profile-avatar-wrap').getBoundingClientRect();
      const copyEl = document.querySelector('.profile-identity-copy');
      const copy = copyEl.getBoundingClientRect();
      const friends = document.querySelector('.profile-identity-main .profile-friends-stat').getBoundingClientRect();
      const footer = document.querySelector('.profile-friends-mobile-footer');
      const countText = document.querySelector('.profile-identity-main .profile-friends-stat-count')?.textContent.trim();
      const labelText = document.querySelector('.profile-identity-main .profile-friends-stat-label')?.textContent.trim();
      const mobileItems = Array.from(document.querySelectorAll('.media-carousel-item')).map((el) => el.getBoundingClientRect());
      const distinctRows = new Set(mobileItems.map((r) => Math.round(r.top / 10))).size;
      const toolbarRect = document.querySelector('.profile-tabs-toolbar')?.getBoundingClientRect();
      const tabsRect = document.querySelector('.profile-tabs-toolbar .profile-tabs')?.getBoundingClientRect();
      const filterRect = document.querySelector('.profile-tabs-toolbar .profile-filter-box')?.getBoundingClientRect();
      return {
        reviewsInTopRight: reviewsBtn.left > backBtn.right,
        reviewsBtnText: reviewsBtnEl.textContent.trim(),
        bannerHasReviewsBtn: Boolean(bannerReviews),
        hasLegacyFooter: Boolean(footer),
        centerDiff: Math.abs((avatar.top + avatar.height / 2) - (copy.top + copy.height / 2)),
        friendsSameRow: friends.left >= copy.right - 1 && Math.abs((friends.top + friends.height / 2) - (copy.top + copy.height / 2)) <= 6,
        copyPaddingEnd: parseFloat(getComputedStyle(copyEl).paddingRight) || 0,
        countText,
        labelText,
        hasTwoRowTrack: Boolean(document.querySelector('.media-carousel-track-two-rows')),
        distinctRows,
        filterVisibleBelowRight: Boolean(
          toolbarRect && tabsRect && filterRect
          && filterRect.top >= tabsRect.bottom - 1
          && Math.abs(filterRect.right - toolbarRect.right) <= 2
        ),
        mobileEpHasCameoBadge: Boolean(document.querySelector('.media-card--episode .bi-eye-fill'))
      };
    })()`);
    assert.equal(mobileProfileMetrics.reviewsInTopRight, true, 'Mobile Your Reviews button must replace Friends count in the top bar');
    assert.ok(mobileProfileMetrics.reviewsBtnText.includes('(2)'), `Mobile reviews button must include reviews count (got ${mobileProfileMetrics.reviewsBtnText})`);
    assert.equal(mobileProfileMetrics.bannerHasReviewsBtn, false, 'Mobile Your Reviews button must no longer sit inside ProfileHeader');
    assert.equal(mobileProfileMetrics.hasLegacyFooter, false, 'Mobile Friends stat must no longer be placed in a separate footer row');
    assert.ok(mobileProfileMetrics.centerDiff <= 4, `Mobile username and email must center vertically against avatar icon (diff ${mobileProfileMetrics.centerDiff})`);
    assert.equal(mobileProfileMetrics.friendsSameRow, true, 'Mobile Friends stat must align on the same row as username and email at the right edge');
    assert.ok(mobileProfileMetrics.copyPaddingEnd >= 8, `Mobile username/email box must keep padding-end before Friends stat (got ${mobileProfileMetrics.copyPaddingEnd}px)`);
    assert.equal(mobileProfileMetrics.countText, '3');
    assert.equal(mobileProfileMetrics.labelText, 'Amici');
    assert.equal(mobileProfileMetrics.hasTwoRowTrack, true, 'Mobile profile media carousel must use two-row track');
    assert.equal(mobileProfileMetrics.distinctRows, 2, 'Mobile profile media carousel must render 2 distinct rows');
    assert.equal(mobileProfileMetrics.filterVisibleBelowRight, true, 'Mobile ProfileMediaFilter must stay visible below preference pills aligned to the right');
    assert.equal(mobileProfileMetrics.mobileEpHasCameoBadge, false, 'Mobile episode card must not render Cameo pill');

    // Visitor mode: reviews section stays collapsed/omitted with zero references on desktop and mobile
    await viewport(1280, 760);
    await evaluate('window.mountProfileLayoutFixture({ visitorUid: "u_visitor_other" })');
    await until('document.querySelector(".profile-username")?.textContent.trim() === "Marco" && document.querySelectorAll(".media-card").length === 8', 'Visitor profile must load the mixed collection by default');
    const visitorDesktop = await evaluate(`(() => {
      const layout = document.querySelector('.profile-split-layout');
      const main = document.querySelector('.profile-main-column');
      return {
        isCollapsedClass: layout.classList.contains('is-reviews-collapsed'),
        widthDiff: Math.abs(layout.getBoundingClientRect().width - main.getBoundingClientRect().width),
        hasReviewsCol: Boolean(document.querySelector('.profile-reviews-column')),
        hasExpandBtn: Boolean(document.querySelector('.profile-reviews-expand-btn')),
        hasMobileReviewsBtn: Boolean(document.querySelector('.profile-mobile-reviews-btn')),
        mentionsReviews: /recension|review/i.test(document.body.innerText)
      };
    })()`);
    assert.equal(visitorDesktop.isCollapsedClass, true, 'Visitor profile split layout must stay collapsed');
    assert.ok(visitorDesktop.widthDiff <= 1, `Visitor profile main column must span full width (diff ${visitorDesktop.widthDiff})`);
    assert.equal(visitorDesktop.hasReviewsCol, false, 'Visitor profile must not render the reviews column');
    assert.equal(visitorDesktop.hasExpandBtn, false, 'Visitor profile must not render the reviews expand button');
    assert.equal(visitorDesktop.hasMobileReviewsBtn, false, 'Visitor profile must not render mobile reviews button');
    assert.equal(visitorDesktop.mentionsReviews, false, 'Visitor profile must not display any reference to reviews on desktop');

    await viewport(375, 812);
    await until('Boolean(document.querySelector(".media-carousel-track-two-rows"))', 'Visitor profile must switch to mobile layout');
    const visitorMobile = await evaluate(`(() => ({
      hasReviewsCol: Boolean(document.querySelector('.profile-reviews-column')),
      hasExpandBtn: Boolean(document.querySelector('.profile-reviews-expand-btn')),
      hasMobileReviewsBtn: Boolean(document.querySelector('.profile-mobile-reviews-btn')),
      mentionsReviews: /recension|review/i.test(document.body.innerText)
    }))()`);
    assert.equal(visitorMobile.hasReviewsCol, false, 'Visitor mobile profile must not render reviews column');
    assert.equal(visitorMobile.hasExpandBtn, false, 'Visitor mobile profile must not render expand button');
    assert.equal(visitorMobile.hasMobileReviewsBtn, false, 'Visitor mobile profile must not render mobile reviews CTA');
    assert.equal(visitorMobile.mentionsReviews, false, 'Visitor mobile profile must not display any reference to reviews');
  } finally {
    await evaluate('window.restoreProfileLayoutFixture()');
  }
  console.log('PASS Profile.jsx smooth reviews collapse, independent scroll, media filter, mobile 2-row carousel, episode card and visitor reviews hiding');

  // Friends.jsx fixed split layout matching Profile.jsx (independent scroll left, fixed user-search placeholder right, mobile search preserved)
  await viewport(1280, 620);
  await evaluate('window.mountFriendsLayoutFixture()');
  await until('document.querySelectorAll(".friend-ticket-card").length === 15 && Boolean(document.querySelector(".friends-search-column"))', 'Friends must render desktop split layout with fixed user-search panel');
  await sleep(420);
  try {
    for (const width of [1280, 820]) {
      await viewport(width, 620);
      await until('Boolean(document.querySelector(".friends-search-column"))', `Friends fixed side search column must be visible at ${width}px`);
      const friendsMetrics = await evaluate(`(() => {
        const main = document.querySelector('.friends-main-column');
        const panel = document.querySelector('.friends-search-column');
        const mainRect = main.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        const topBefore = panelRect.top;
        main.scrollTop = 140;
        const scrolled = main.scrollTop;
        const topAfter = panel.getBoundingClientRect().top;
        main.scrollTop = 0;
        return {
          sideBySide: panelRect.left >= mainRect.right - 1 && panelRect.width >= 240,
          hasSideSearchInput: Boolean(panel.querySelector('.friends-search-panel form.navbar-search.friends-searchbar .input-navbar')),
          hasSideSearchFilter: Boolean(panel.querySelector('.friends-search-panel .navbar-search-filter')),
          hasSideSearchButton: Boolean(panel.querySelector('.friends-search-panel button[type="submit"]')),
          hasCollapseControl: Boolean(document.querySelector('.friends-search-collapse-btn, .friends-search-expand-btn')),
          hasMobileSearchBtnOnDesktop: Boolean(document.querySelector('.friends-mobile-search-btn')),
          hasFriendsFilterBox: Boolean(main.querySelector('.friends-filter-box .friends-filter-input')),
          docOverflow: document.documentElement.scrollHeight - document.documentElement.clientHeight,
          scrolled,
          panelDelta: Math.abs(topAfter - topBefore)
        };
      })()`);
      assert.equal(friendsMetrics.sideBySide, true, `Friends right search section must sit beside main column at ${width}px`);
      assert.equal(friendsMetrics.hasSideSearchInput, true, 'Friends right search section must reuse SearchBar input');
      assert.equal(friendsMetrics.hasSideSearchFilter, false, 'Friends SearchBar must omit trailing filter dropdown');
      assert.equal(friendsMetrics.hasSideSearchButton, true, 'Friends right search section must render the SearchBar submit button');
      const searchLayout = await evaluate(`(() => {
        const listPadTop = parseFloat(getComputedStyle(document.querySelector('.friends-search-scroll-list')).paddingTop) || 0;
        const btnStyle = getComputedStyle(document.querySelector('.friends-search-panel .navSearchBar-button'));
        return { listPadTop, btnPadLeft: parseFloat(btnStyle.paddingLeft) || 0, btnPadRight: parseFloat(btnStyle.paddingRight) || 0 };
      })()`);
      assert.ok(searchLayout.listPadTop >= 4, `Friends search scroll list must keep top padding for focus/hover lift (got ${searchLayout.listPadTop}px)`);
      assert.equal(searchLayout.btnPadLeft, 0, 'SearchBar icon button must not add extra horizontal padding');
      assert.equal(searchLayout.btnPadRight, 0, 'SearchBar icon button must not add extra horizontal padding');
      assert.equal(friendsMetrics.hasCollapseControl, false, 'Friends right search section must stay fixed and non-collapsible');
      assert.equal(friendsMetrics.hasMobileSearchBtnOnDesktop, false, 'Friends desktop/tablet header must not show mobile SearchFriends button');
      assert.equal(friendsMetrics.hasFriendsFilterBox, true, 'Friends desktop/tablet section must render local friends filter box');
      assert.ok(friendsMetrics.docOverflow <= 1, `Friends split layout must not produce outer document scroll at ${width}px (overflow ${friendsMetrics.docOverflow})`);
      assert.ok(friendsMetrics.scrolled > 0, `Friends main column must scroll independently at ${width}px`);
      assert.ok(friendsMetrics.panelDelta <= 1, `Friends right search panel must stay fixed while main column scrolls at ${width}px (delta ${friendsMetrics.panelDelta})`);
    }

    // Verify local friends filter box filters friends in memory without remote searches
    await viewport(1280, 620);
    const searchesBeforeFilter = await evaluate('window.__friendsFixtureCounters.searches');
    await evaluate(`(() => {
      const input = document.querySelector('.friends-filter-input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'amico 12');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await until('document.querySelectorAll(".friend-ticket-card").length === 1', 'Local friends filter must narrow grid to matching friend');
    assert.equal(await evaluate('window.__friendsFixtureCounters.searches'), searchesBeforeFilter, 'Local friends filter must not trigger remote searchUsersByUsername');
    await evaluate('document.querySelector(".friends-filter-clear").click()');
    await until('document.querySelectorAll(".friend-ticket-card").length === 15', 'Clearing local friends filter must restore all friends');

    // Verify search results render inline as a scrollable list without a floating box
    await evaluate(`(() => {
      const input = document.querySelector('.friends-search-panel .friends-searchbar .input-navbar');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'mar');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await evaluate('document.querySelector(".friends-search-panel .friends-searchbar .navSearchBar-button").click()');
    await until('Boolean(document.querySelector(".friends-search-results .friends-search-result-row"))', 'Friends search results must render inside inline list');
    const resultsBox = await evaluate(`(() => {
      const s = getComputedStyle(document.querySelector('.friends-search-results'));
      return { position: s.position, borderTopWidth: s.borderTopWidth, backgroundColor: s.backgroundColor, overflowY: s.overflowY };
    })()`);
    assert.equal(resultsBox.position, 'static', 'Search results must flow inside the panel instead of floating');
    assert.equal(resultsBox.borderTopWidth, '0px', 'Search results list must have no outer border');
    assert.equal(resultsBox.backgroundColor, 'rgba(0, 0, 0, 0)', 'Search results list must have no outer box background');
    assert.equal(resultsBox.overflowY, 'auto', 'Search results list must scroll independently');

    await viewport(375, 812);
    await until('!document.querySelector(".friends-search-column") && Boolean(document.querySelector(".friends-mobile-search-btn")) && Boolean(document.querySelector(".friends-filter-box"))', 'Friends mobile layout must render local friends filter box and top-right SearchFriends button');
    const mobileFriendsBar = await evaluate(`(() => {
      const back = document.querySelector('.friends-top-bar .back-btn').getBoundingClientRect();
      const btn = document.querySelector('.friends-top-bar .friends-mobile-search-btn').getBoundingClientRect();
      return { rightOfBack: btn.left > back.right, hasInlineSearchBar: Boolean(document.querySelector('.friends-searchbar')) };
    })()`);
    assert.equal(mobileFriendsBar.rightOfBack, true, 'Mobile search users button must sit on the right of the top bar');
    assert.equal(mobileFriendsBar.hasInlineSearchBar, false, 'Friends mobile main page must replace inline SearchBar with local filter box');

    // Empty incoming/outgoing tabs must have no top separator and no background gradient
    for (const tabLabel of ['Richieste Ricevute', 'Richieste Inviate']) {
      await evaluate(`[...document.querySelectorAll('.friends-tab-btn')].find((btn) => btn.textContent.includes(${JSON.stringify(tabLabel)})).click()`);
      await until('Boolean(document.querySelector(".friends-editorial-empty"))', `Empty state must render for ${tabLabel}`);
      const emptyStyle = await evaluate(`(() => { const s = getComputedStyle(document.querySelector('.friends-editorial-empty')); return { borderTopWidth: s.borderTopWidth, backgroundImage: s.backgroundImage, backgroundColor: s.backgroundColor }; })()`);
      assert.equal(emptyStyle.borderTopWidth, '0px', `${tabLabel} empty state must have no top border`);
      assert.equal(emptyStyle.backgroundImage, 'none', `${tabLabel} empty state must have no background gradient`);
      assert.equal(emptyStyle.backgroundColor, 'rgba(0, 0, 0, 0)', `${tabLabel} empty state must have transparent background`);
    }

    // Mobile SearchFriends navigation must reuse shared SocialViewModel with zero extra loadSocialData calls
    const loadsBeforeSearchPage = await evaluate('window.__friendsFixtureCounters.loads');
    await evaluate('document.querySelector(".friends-mobile-search-btn").click()');
    await until('Boolean(document.querySelector(".friends-search-page .friends-searchbar"))', 'Clicking mobile search CTA must open SearchFriends page');
    assert.equal(await evaluate('window.__friendsFixtureCounters.loads'), loadsBeforeSearchPage, 'Navigating from Friends to SearchFriends must not repeat loadSocialData');
    await evaluate(`(() => {
      const input = document.querySelector('.friends-search-page .friends-searchbar .input-navbar');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'mar');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await evaluate('document.querySelector(".friends-search-page .friends-searchbar .navSearchBar-button").click()');
    await until('Boolean(document.querySelector(".friends-search-page .friends-search-result-row"))', 'SearchFriends page must display remote search results below SearchBar');
    await evaluate('document.querySelector(".friends-search-result-row button").click()');
    await evaluate('document.querySelector(".friends-search-page .back-btn").click()');
    await until('Boolean(document.querySelector(".friends-tabs-bar"))', 'Back must restore Friends');
    await evaluate('window.finishFriendRequest()');
    await until('document.querySelector(".friend-ticket-card")?.textContent.includes("MarcoFound")', 'Returning to outgoing requests must preserve a pending send');
    assert.equal(await evaluate('window.__friendsFixtureCounters.loads'), loadsBeforeSearchPage, 'Back must not reload social data');

    await evaluate('window.setCameosOffline(true)');
    await until('document.querySelectorAll(".friends-page [role=alert]").length === 1 && !document.querySelector(".friends-tabs-bar, .friend-ticket-card")', 'Offline Friends must hide lists and show a single notice');
    await evaluate('window.setCameosOffline(false)');
    await until('Boolean(document.querySelector(".friends-tabs-bar"))', 'Reconnection must reload the lists');
    assert.equal(await evaluate('window.__friendsFixtureCounters.loads'), loadsBeforeSearchPage + 1);
  } finally {
    await evaluate('window.restoreFriendsLayoutFixture()');
  }
  console.log('PASS Friends.jsx fixed two-section split layout matching Profile.jsx with independent scroll and user-search placeholder');

  // CameoCarousel, FriendAvatar, GlareHover, and Friends full functional + 9-viewport responsive validation
  await viewport(1280, 720);
  await evaluate('window.mountCameoCarouselValidationFixture()');
  await until('document.querySelectorAll(".cast-card").length === 12', 'CameoCarousel must render 12 cameos');
  try {
    const cameoInitial = await evaluate(`(() => {
      const link = document.querySelectorAll('.cast-card a')[2];
      link.focus();
      window.__focusedCameoLink = link;
      return {
        title: document.querySelector('h2')?.textContent?.trim(),
        prevLabel: document.querySelector('.carousel-navigation button:first-child')?.getAttribute('aria-label'),
        activeHref: document.activeElement?.getAttribute('href')
      };
    })()`);
    assert.equal(cameoInitial.title, 'Camei Presenti');
    assert.equal(cameoInitial.prevLabel, 'Scorri indietro camei');
    await evaluate('window.setCameoItems((prev) => [prev[2], ...prev.filter((_, i) => i !== 2)])');
    await until('document.querySelector(".cast-card a")?.getAttribute("href") === "/Cameos/person/502"', 'CameoCarousel must reorder cards');
    const cameoAfterReorder = await evaluate(`({
      sameNode: document.querySelector('.cast-card a') === window.__focusedCameoLink,
      focusKept: document.activeElement === window.__focusedCameoLink
    })`);
    assert.equal(cameoAfterReorder.sameNode, true, 'Stable cameo.id key must preserve DOM node across reorder');
    assert.equal(cameoAfterReorder.focusKept, true, 'Stable cameo.id key must preserve keyboard focus across reorder');
    await evaluate('window.setCameoLang("en")');
    await until('document.querySelector("h2")?.textContent?.trim() === "Cameos Present"', 'CameoCarousel must react to language change');
    assert.equal(await evaluate('document.querySelector(".carousel-navigation button:first-child")?.getAttribute("aria-label")'), 'Scroll previous cameos');
    await evaluate('document.querySelector(".carousel-navigation button:last-child").click()');
    await until('(document.querySelector(".cast-carousel-track")?.scrollLeft || 0) > 0', 'CameoCarousel next button must scroll track');
    await evaluate('window.setCameoItems([])');
    await until('document.querySelectorAll(".cast-card").length === 0 && !document.querySelector("h2")', 'Empty CameoCarousel must render null');
  } finally {
    await evaluate('delete window.__focusedCameoLink; window.restoreCameoCarouselValidation()');
  }

  await evaluate('window.mountFriendAvatarValidationFixture()');
  await until('document.querySelector(".friend-avatar-monogram")?.textContent === "MR"', 'FriendAvatar without photoURL must render monogram');
  try {
    await evaluate('window.setAvatarPhoto("http://127.0.0.1:1/nonexistent-avatar.png")');
    await until('Boolean(document.querySelector(".friend-avatar-monogram")) && !document.querySelector(".friend-avatar-img")', 'FriendAvatar must fall back to monogram on broken image');
    const validSvg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#10b981"/></svg>');
    await evaluate(`window.setAvatarPhoto(${JSON.stringify(validSvg)})`);
    await until('Boolean(document.querySelector(".friend-avatar-img")) && !document.querySelector(".friend-avatar-monogram")', 'FriendAvatar must recover when photoURL changes to valid image');
  } finally {
    await evaluate('window.restoreFriendAvatarValidation()');
  }

  await evaluate('window.mountGlareTouchValidationFixture({ emulateTouch: true })');
  await until('Boolean(document.querySelector(".glare-hover"))', 'GlareHover touch fixture must mount');
  try {
    const touchGlare = await evaluate('window.__glareCounters');
    assert.deepEqual(touchGlare, { roCreated: 0, roDisconnected: 0, ioCreated: 0, ioDisconnected: 0, added: 0, removed: 0 }, 'GlareHover mode="hover" on touch must register 0 observers and 0 listeners');
  } finally {
    await evaluate('window.restoreGlareTouchValidation()');
  }

  await evaluate('window.mountGlareTouchValidationFixture({ emulateTouch: false })');
  await until('window.__glareCounters.roCreated === 1 && window.__glareCounters.ioCreated === 1 && window.__glareCounters.added === 5', 'GlareHover on desktop must initialize observers and 5 listeners');
  try {
    await evaluate('window.unmountGlareValidation()');
    await until('!document.querySelector(".glare-hover")', 'GlareHover desktop fixture must unmount');
    const desktopCleanup = await evaluate('window.__glareCounters');
    assert.equal(desktopCleanup.roDisconnected, desktopCleanup.roCreated, 'GlareHover must disconnect ResizeObserver on unmount');
    assert.equal(desktopCleanup.ioDisconnected, desktopCleanup.ioCreated, 'GlareHover must disconnect IntersectionObserver on unmount');
    assert.equal(desktopCleanup.removed, desktopCleanup.added, 'GlareHover must remove all event listeners on unmount');
  } finally {
    await evaluate('window.restoreGlareTouchValidation()');
  }

  await viewport(1440, 820);
  await evaluate('window.mountFriendsFunctionalFixture()');
  await until('document.querySelectorAll(".friend-ticket-card").length === 4', 'Friends functional fixture must render 4 friends');
  try {
    // 1. Email-only friend must not duplicate email in subtitle; ConfirmDialog must show email in italics
    const emailCardState = await evaluate(`(() => {
      const cards = [...document.querySelectorAll('.friend-ticket-card')];
      const emailCard = cards.find((c) => c.querySelector('.friend-card-name')?.textContent?.includes('solo.email@cameos.app'));
      return {
        found: Boolean(emailCard),
        hasSubtitle: Boolean(emailCard?.querySelector('.friend-card-meta'))
      };
    })()`);
    assert.equal(emailCardState.found, true, 'Email-only friend must display email as name');
    assert.equal(emailCardState.hasSubtitle, false, 'Email-only friend must not duplicate email in subtitle');

    await evaluate(`(() => {
      const card = [...document.querySelectorAll('.friend-ticket-card')].find((c) => c.querySelector('.friend-card-name')?.textContent?.includes('solo.email@cameos.app'));
      card.querySelector('.friend-ticket-actions button').click();
    })()`);
    await until('Boolean(document.querySelector("dialog.confirm-dialog-backdrop[open]"))', 'Clicking remove friend must open ConfirmDialog');
    const dialogMetrics = await evaluate(`(() => {
      const dialog = document.querySelector('dialog.confirm-dialog-backdrop');
      const card = dialog.querySelector('.confirm-dialog-card');
      const msg = dialog.querySelector('.confirm-dialog-message');
      const em = msg.querySelector('em');
      const [yesBtn, noBtn] = [...dialog.querySelectorAll('.confirm-dialog-btn')];
      const nav = document.querySelector('.navbar-top-bar');
      const bg = getComputedStyle(card).backgroundColor;
      const alphaMatch = bg.match(/rgba\\([^,]+,[^,]+,[^,]+,\\s*([0-9.]+)\\)/);
      return {
        emText: em?.textContent,
        backdropBg: getComputedStyle(dialog).backgroundColor,
        cardOpaque: !alphaMatch || Number(alphaMatch[1]) === 1,
        belowNav: card.getBoundingClientRect().top >= nav.getBoundingClientRect().bottom - 1,
        buttonsBelowMsg: yesBtn.getBoundingClientRect().top >= msg.getBoundingClientRect().bottom - 1,
        buttonsSideBySide: Math.abs(yesBtn.getBoundingClientRect().top - noBtn.getBoundingClientRect().top) <= 1,
        yesText: yesBtn.textContent.trim(),
        noText: noBtn.textContent.trim()
      };
    })()`);
    assert.equal(dialogMetrics.emText, 'solo.email@cameos.app', 'ConfirmDialog must identify email-only friend by email in italics');
    assert.equal(dialogMetrics.backdropBg, 'rgba(0, 0, 0, 0)', 'ConfirmDialog backdrop must stay transparent');
    assert.equal(dialogMetrics.cardOpaque, true, 'ConfirmDialog card must be 100% opaque');
    assert.equal(dialogMetrics.belowNav, true, 'ConfirmDialog must sit below .navbar-top-bar');
    assert.equal(dialogMetrics.buttonsBelowMsg, true, 'ConfirmDialog buttons must sit below the message body');
    assert.equal(dialogMetrics.buttonsSideBySide, true, 'ConfirmDialog buttons must sit side-by-side');
    assert.equal(dialogMetrics.yesText, 'Sì');
    assert.equal(dialogMetrics.noText, 'No');

    // 2. Going offline while ConfirmDialog is open must clear pendingConfirm so it never reappears on reconnect
    await evaluate('window.setCameosOffline(true)');
    await until('!document.querySelector("dialog.confirm-dialog-backdrop[open]")', 'Offline mode must dismiss ConfirmDialog');
    await evaluate('window.setCameosOffline(false)');
    await until('document.querySelectorAll(".friend-ticket-card").length === 4', 'Reconnection must restore Friends list');
    assert.equal(await evaluate('Boolean(document.querySelector("dialog.confirm-dialog-backdrop[open]"))'), false, 'ConfirmDialog must not reappear after reconnect');

    // 3. Local filter: no-results state + reset on tab switch
    await evaluate(`(() => {
      const input = document.querySelector('.friends-filter-input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'nessuno_match_xyz');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await until('Boolean(document.querySelector(".friends-editorial-empty")) && document.querySelector(".friends-section-count")?.textContent === "(0)"', 'Unmatched filter must show empty filtered state and (0)');
    await evaluate(`[...document.querySelectorAll('.friends-tab-btn')].find((b) => b.textContent.includes('Richieste Ricevute')).click()`);
    await until('document.querySelectorAll(".friend-ticket-incoming").length === 2', 'Incoming tab must render 2 incoming requests');

    // 4. Incoming request date formatting, slow accept disabled state (buttons + ClickSpark), and reject
    const incomingDate = await evaluate('document.querySelector(".friend-ticket-incoming .friend-card-meta")?.textContent');
    assert.ok(incomingDate && incomingDate.includes('10/04/2026') && !incomingDate.includes('—'), `Incoming request must show formatted date (got ${incomingDate})`);
    await evaluate('window.__friendsFuncState.slowAccept = true');
    await evaluate('document.querySelector(".friend-ticket-incoming .btn-success").click()');
    await until('document.querySelector(".friend-ticket-incoming .btn-success")?.disabled === true', 'Slow accept must disable FriendCard action buttons');
    const disabledWhileLoading = await evaluate(`(() => {
      const btns = [...document.querySelectorAll('.friend-ticket-incoming .friend-ticket-actions button')];
      const allDisabled = btns.length === 4 && btns.every((b) => b.disabled);
      const acceptBtn = document.querySelector('.friend-ticket-incoming .btn-success');
      const sparkHost = acceptBtn.parentElement;
      const canvasesBefore = sparkHost.querySelectorAll('canvas').length;
      sparkHost.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 }));
      acceptBtn.click();
      return { allDisabled, canvasesAdded: sparkHost.querySelectorAll('canvas').length - canvasesBefore, acceptCalls: window.__friendsFuncState.acceptCalls };
    })()`);
    assert.equal(disabledWhileLoading.allDisabled, true, 'All FriendCard buttons must disable during in-flight write');
    assert.equal(disabledWhileLoading.canvasesAdded, 0, 'Disabled ClickSpark must not spawn sparks during in-flight write');
    assert.equal(disabledWhileLoading.acceptCalls, 1, 'Disabled Accept button must ignore repeated clicks');
    await evaluate('window.__friendsFuncState.resolveSlowAccept()');
    await until('document.querySelectorAll(".friend-ticket-incoming").length === 1', 'Resolving accept must remove incoming request');
    assert.equal(await evaluate('window.__friendsFuncState.syncCalls'), 1, 'Accept must call syncProfileFriends');
    await evaluate('document.querySelector(".friend-ticket-incoming .btn-outline-danger").click()');
    await until('Boolean(document.querySelector(".friends-editorial-empty"))', 'Rejecting remaining incoming request must empty incoming tab without dialog');

    // 5. Outgoing cancel confirmation in FriendRequestList AND uniform confirmation in SearchUsers
    await evaluate(`[...document.querySelectorAll('.friends-tab-btn')].find((b) => b.textContent.includes('Richieste Inviate')).click()`);
    await until('document.querySelectorAll(".friend-ticket-outgoing").length === 2', 'Outgoing tab must render 2 outgoing requests');
    await evaluate('document.querySelector(".friend-ticket-outgoing .friend-ticket-actions button").click()');
    await until('Boolean(document.querySelector("dialog.confirm-dialog-backdrop[open]"))', 'Cancelling from FriendRequestList must open ConfirmDialog');
    await evaluate('document.querySelectorAll("dialog.confirm-dialog-backdrop .confirm-dialog-btn")[1].click()');
    await until('!document.querySelector("dialog.confirm-dialog-backdrop[open]")', 'Clicking No must dismiss dialog without cancelling');
    assert.equal(await evaluate('document.querySelectorAll(".friend-ticket-outgoing").length'), 2);
    await evaluate('document.querySelector(".friend-ticket-outgoing .friend-ticket-actions button").click()');
    await until('Boolean(document.querySelector("dialog.confirm-dialog-backdrop[open]"))', 'Re-clicking cancel must open ConfirmDialog');
    await evaluate('document.querySelectorAll("dialog.confirm-dialog-backdrop .confirm-dialog-btn")[0].click()');
    await until('document.querySelectorAll(".friend-ticket-outgoing").length === 1', 'Confirming Sì must cancel outgoing request');

    // SearchUsers: error alert, then search results -> cancel outgoing via ConfirmDialog, remove friend via ConfirmDialog
    await evaluate('window.__friendsFuncState.searchShouldFail = true');
    await evaluate(`(() => {
      const input = document.querySelector('.friends-search-panel .friends-searchbar .input-navbar');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'test');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await evaluate('document.querySelector(".friends-search-panel .friends-searchbar .navSearchBar-button").click()');
    await until('Boolean(document.querySelector(".friends-search-results [role=alert]"))', 'Search error must display alert in SearchUsers');

    await evaluate('window.__friendsFuncState.searchShouldFail = false');
    await evaluate('document.querySelector(".friends-search-panel .friends-searchbar .navSearchBar-button").click()');
    await until('document.querySelectorAll(".friends-search-result-row").length === 4', 'SearchUsers must display 4 mocked results');
    await evaluate(`(() => {
      const row = [...document.querySelectorAll('.friends-search-result-row')].find((r) => r.textContent.includes('SaraRicerca'));
      row.querySelector('button').click();
    })()`);
    await until('Boolean(document.querySelector("dialog.confirm-dialog-backdrop[open]"))', 'Cancelling outgoing request from SearchUsers must open same ConfirmDialog');
    await evaluate('document.querySelectorAll("dialog.confirm-dialog-backdrop .confirm-dialog-btn")[0].click()');
    await until('document.querySelectorAll(".friend-ticket-outgoing").length === 0', 'Confirming cancel from SearchUsers must remove outgoing request');

    await evaluate(`(() => {
      const row = [...document.querySelectorAll('.friends-search-result-row')].find((r) => r.textContent.includes('giuggiolidaniel'));
      row.querySelector('button').click();
    })()`);
    await until('document.querySelector("dialog.confirm-dialog-backdrop em")?.textContent === "giuggiolidaniel"', 'Clicking Amici pill in SearchUsers must open ConfirmDialog with italic username');
    await evaluate('document.querySelectorAll("dialog.confirm-dialog-backdrop .confirm-dialog-btn")[0].click()');
    await until('!document.querySelector("dialog.confirm-dialog-backdrop[open]") && window.__friendsFuncState.removeCalls === 1', 'Confirming remove from SearchUsers must remove friend');

    // Return to Friends tab -> verify local filter was reset on unmount/remount
    await evaluate(`[...document.querySelectorAll('.friends-tab-btn')].find((b) => b.textContent.includes('I Tuoi Amici')).click()`);
    await until('document.querySelector(".friends-filter-input")?.value === "" && document.querySelectorAll(".friend-ticket-card").length === 4', 'Switching back to Friends tab must reset local filter');

    // 6. Responsive 9-viewport geometric check (§12.4: 320, 375, 390, 768, 820, 992, 1200, 1440, 1920)
    for (const width of [320, 375, 390, 768, 820, 992, 1200, 1440, 1920]) {
      await viewport(width, 800);
      await sleep(80);
      const geo = await evaluate(`(() => {
        const cards = [...document.querySelectorAll('.friend-ticket-card')];
        const cardOverflow = cards.some((c) => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().right > window.innerWidth + 1);
        const minNameWidth = Math.min(...cards.map((c) => c.querySelector('.friend-card-name').getBoundingClientRect().width));
        const rows = new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top)));
        const cols = Math.max(...[...rows].map((top) => cards.filter((c) => Math.abs(Math.round(c.getBoundingClientRect().top) - top) <= 2).length));
        const filterFont = parseFloat(getComputedStyle(document.querySelector('.friends-filter-input')).fontSize) || 0;
        const searchBar = document.querySelector('.friends-search-panel .friends-searchbar');
        const header = document.querySelector('.friends-search-header');
        return {
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cardOverflow,
          minNameWidth: Math.round(minNameWidth),
          cols,
          filterFont,
          searchBarHeight: searchBar ? Math.round(searchBar.getBoundingClientRect().height) : null,
          headerDisplay: header ? getComputedStyle(header).display : null
        };
      })()`);
      assert.ok(geo.docOverflow <= 1, `No horizontal overflow at ${width}px (got ${geo.docOverflow}px)`);
      assert.equal(geo.cardOverflow, false, `FriendCard with long unbreakable email must not overflow at ${width}px`);
      assert.ok(geo.minNameWidth >= 150, `FriendCard text column must stay generously readable at ${width}px (got ${geo.minNameWidth}px)`);
      if (width < 768) {
        assert.ok(geo.filterFont >= 16, `Filter input font-size must be >= 16px at ${width}px (got ${geo.filterFont}px)`);
        assert.equal(geo.cols, 1, `Mobile ${width}px must render 1 column`);
      } else {
        assert.equal(geo.headerDisplay, 'flex', `SearchUsers header must display flex at ${width}px`);
        assert.ok(geo.searchBarHeight >= 30 && geo.searchBarHeight <= 48, `SearchBar height must stay compact at ${width}px (got ${geo.searchBarHeight}px)`);
      }
    }

    // Mobile SearchFriends: check header hidden via d-none d-md-flex and SearchBar height intact
    await viewport(375, 812);
    await until('Boolean(document.querySelector(".friends-mobile-search-btn"))', 'Mobile viewport must render SearchFriends button');
    await evaluate('document.querySelector(".friends-mobile-search-btn").click()');
    await until('Boolean(document.querySelector(".friends-search-page .friends-searchbar"))', 'Mobile SearchFriends must mount');
    const mobileSearchGeo = await evaluate(`(() => {
      const header = document.querySelector('.friends-search-page .friends-search-header');
      const bar = document.querySelector('.friends-search-page .friends-searchbar');
      return {
        headerDisplay: header ? getComputedStyle(header).display : null,
        barHeight: Math.round(bar.getBoundingClientRect().height),
        barRadius: getComputedStyle(bar).borderRadius,
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    })()`);
    assert.equal(mobileSearchGeo.headerDisplay, 'none', 'SearchUsers header must be hidden on mobile via d-none d-md-flex');
    assert.ok(mobileSearchGeo.barHeight >= 40 && mobileSearchGeo.barHeight <= 48, `Mobile SearchFriends SearchBar height must be ~44px (got ${mobileSearchGeo.barHeight}px)`);
    assert.equal(mobileSearchGeo.barRadius, '8px', 'Mobile SearchFriends SearchBar radius must be 0.5rem (8px)');
    assert.ok(mobileSearchGeo.docOverflow <= 1, 'Mobile SearchFriends must have no horizontal overflow');

    // 7. Account switch must remount FriendsContent and load new account friends cleanly
    await evaluate('document.querySelector(".friends-search-page .back-btn").click()');
    await until('Boolean(document.querySelector(".friends-tabs-bar"))', 'Back must return to Friends');
    await evaluate('window.switchFriendsAccount("u_b")');
    await until('document.querySelectorAll(".friend-ticket-card").length === 1 && document.querySelector(".friend-card-name")?.textContent === "NuovoAccountAmico"', 'Account switch must reset FriendsContent and load new user friends');
  } finally {
    await evaluate('window.restoreFriendsFunctionalFixture()');
  }
  console.log('PASS CameoCarousel, FriendAvatar, GlareHover, Friends/FriendRequestList/SearchUsers/ConfirmDialog functional and 9-viewport checks');

  // Verify Movies.jsx and TVSeries.jsx no longer mount ReviewSection, and verify ReviewSection delete + hover padding + star click toggle
  await viewport(1280, 760);
  await evaluate('window.mountReviewStarFixture()');
  await until('Boolean(document.querySelector(".review-write-btn")) && Boolean(document.querySelector(".review-card .review-text"))', 'ReviewSection fixture must render review card and write button');
  try {
    const reviewHeaderState = await evaluate(`(() => ({
      hasDeleteBtn: Boolean(document.querySelector('.review-section-header .bi-trash3')),
      trackPadTop: parseFloat(getComputedStyle(document.querySelector('.review-track')).paddingTop) || 0
    }))()`);
    assert.equal(reviewHeaderState.hasDeleteBtn, true, 'Published own review must show trash Delete button');
    assert.ok(reviewHeaderState.trackPadTop >= 4, `Review track must keep top padding for hover lift (got ${reviewHeaderState.trackPadTop}px)`);
    await evaluate('document.querySelector(".review-write-btn[aria-label=\\"Modifica\\"]").click()');
    await until('document.querySelectorAll(".review-star-btn").length === 5', 'Review modal must render 5 star buttons');
    const starCheck = await evaluate(`(async () => {
      const stars = [...document.querySelectorAll('.review-star-btn')];
      const readLabel = () => document.querySelector('.modal-body small')?.textContent?.trim();
      const initial = readLabel();
      stars[2].click();
      await new Promise((r) => setTimeout(r, 20));
      const firstClick = readLabel();
      stars[2].click();
      await new Promise((r) => setTimeout(r, 20));
      const secondClick = readLabel();
      stars[0].click();
      await new Promise((r) => setTimeout(r, 20));
      const starOneClick = readLabel();
      const cardText = document.querySelector('.review-card .review-text')?.textContent?.trim();
      return { initial, firstClick, secondClick, starOneClick, cardText };
    })()`);
    assert.equal(starCheck.initial, '4 su 5 stelle', 'Edit modal must preload existing rating 4');
    assert.equal(starCheck.firstClick, '3 su 5 stelle', 'First click on 3rd star must set full rating 3');
    assert.equal(starCheck.secondClick, '2.5 su 5 stelle', 'Second click on 3rd star must set half rating 2.5');
    assert.equal(starCheck.starOneClick, '1 su 5 stelle', 'Clicking 1st star must stay at minimum valid rating 1');
    assert.equal(starCheck.cardText, 'Test card text', 'Review card must render text without decorative quotes');
  } finally {
    await evaluate('window.restoreReviewStarFixture()');
  }
  console.log('PASS ReviewSection star click full/half toggle and aligned review cards');

  await evaluate('window.mountSeriesReviewFixture()');
  await until('document.querySelectorAll(".review-card").length === 3', 'TV ReviewSection fixture must render 3 aggregated reviews');
  try {
    const initialState = await evaluate(`(() => ({
      headerDelete: Boolean(document.querySelector('.review-section-header .bi-trash3')),
      headerWriteLabel: document.querySelector('.review-section-header .review-write-btn')?.getAttribute('aria-label'),
      cardActionsCount: document.querySelectorAll('.review-card button[aria-label="Modifica"]').length,
      otherCardActions: [...document.querySelectorAll('.review-card')].find((el) => el.textContent.includes('Alex'))?.querySelectorAll('button[aria-label="Modifica"], button[aria-label="Elimina"]').length
    }))()`);
    assert.deepEqual(initialState, {
      headerDelete: false,
      headerWriteLabel: 'Scrivi una Recensione',
      cardActionsCount: 2,
      otherCardActions: 0
    });

    // Create modal: compact scrollable Bootstrap dropdowns, prefill existing season/episode, submit new episode review
    await evaluate('document.querySelector(".review-section-header .review-write-btn").click()');
    await until('document.querySelectorAll(".modal-body .dropdown-toggle").length === 2', 'TV review modal must render Season and Episode dropdowns');
    const selectFlow = await evaluate(`(async () => {
      const wait = () => new Promise((r) => setTimeout(r, 25));
      const pick = async (toggle, label) => {
        toggle.click();
        await wait();
        const menu = toggle.parentElement.querySelector('.dropdown-menu');
        const maxH = parseFloat(getComputedStyle(menu).maxHeight);
        [...menu.querySelectorAll('.dropdown-item')].find((el) => el.textContent.trim() === label).click();
        await wait();
        return maxH;
      };
      const [seasonToggle, episodeToggle] = document.querySelectorAll('.modal-body .dropdown-toggle');
      const initialEpDisabled = episodeToggle.disabled;
      const seasonMenuMaxH = await pick(seasonToggle, 'Stagione 1');
      const s1Text = document.querySelector('.modal-body textarea').value;
      const s1Rating = document.querySelector('.modal-body small').textContent.trim();
      const episodeMenuMaxH = await pick(episodeToggle, 'Episodio 2');
      const e2Text = document.querySelector('.modal-body textarea').value;
      const e2Rating = document.querySelector('.modal-body small').textContent.trim();
      await pick(episodeToggle, 'Episodio 1');
      const e1Text = document.querySelector('.modal-body textarea').value;
      document.querySelectorAll('.review-star-btn')[2].click();
      await wait();
      document.querySelector('.modal-footer button[type="submit"]').click();
      await new Promise((r) => setTimeout(r, 40));
      return { initialEpDisabled, seasonMenuMaxH, episodeMenuMaxH, s1Text, s1Rating, e2Text, e2Rating, e1Text };
    })()`);
    assert.ok(selectFlow.seasonMenuMaxH > 0 && selectFlow.seasonMenuMaxH <= 180, `Season dropdown height must be capped (got ${selectFlow.seasonMenuMaxH}px)`);
    assert.ok(selectFlow.episodeMenuMaxH > 0 && selectFlow.episodeMenuMaxH <= 180, `Episode dropdown height must be capped (got ${selectFlow.episodeMenuMaxH}px)`);
    assert.deepEqual(
      {
        initialEpDisabled: selectFlow.initialEpDisabled,
        s1Text: selectFlow.s1Text,
        s1Rating: selectFlow.s1Rating,
        e2Text: selectFlow.e2Text,
        e2Rating: selectFlow.e2Rating,
        e1Text: selectFlow.e1Text
      },
      {
        initialEpDisabled: true,
        s1Text: 'Mia recensione S1',
        s1Rating: '4 su 5 stelle',
        e2Text: 'Mio episodio',
        e2Rating: '5 su 5 stelle',
        e1Text: ''
      }
    );
    await until('window.seriesReviewActions.saved.length === 1', 'Submitting episode target must call saveReview');
    assert.equal(await evaluate('window.seriesReviewActions.saved[0].targetKey'), 'episode:888:1:1');
    assert.equal(await evaluate('window.seriesReviewActions.saved[0].rating'), 3);

    // Edit from own season card: dropdowns locked to Season 1 and prefilled
    await evaluate('[...document.querySelectorAll(".review-card")].find((el) => el.textContent.includes("Mia recensione S1")).querySelector("button[aria-label=\\"Modifica\\"]").click()');
    await until('document.querySelectorAll(".modal-body .dropdown-toggle").length === 2', 'Card Edit must reopen modal');
    const editState = await evaluate(`(() => {
      const [s, e] = document.querySelectorAll('.modal-body .dropdown-toggle');
      return { sVal: s.textContent.trim(), sDisabled: s.disabled, eVal: e.textContent.trim(), eDisabled: e.disabled, rating: document.querySelector('.modal-body small').textContent.trim() };
    })()`);
    assert.deepEqual(editState, { sVal: 'Stagione 1', sDisabled: true, eVal: 'Intera stagione', eDisabled: true, rating: '4 su 5 stelle' });
    await evaluate('document.querySelector(".modal-footer button[type=\\"button\\"]").click()');
    await until('!document.querySelector(".modal-body")', 'Cancel must close modal');

    // Delete from own season card: ConfirmDialog opens outside Modal and deletes that exact review ID
    await evaluate('[...document.querySelectorAll(".review-card")].find((el) => el.textContent.includes("Mia recensione S1")).querySelector("button[aria-label=\\"Elimina\\"]").click()');
    await until('Boolean(document.querySelector("dialog.confirm-dialog-backdrop[open]"))', 'Card Delete must open ConfirmDialog');
    assert.equal(await evaluate('Boolean(document.querySelector(".modal-body"))'), false, 'ConfirmDialog must not nest inside Bootstrap Modal');
    await evaluate('document.querySelector("dialog.confirm-dialog-backdrop .btn-success").click()');
    await until('window.seriesReviewActions.removed.length === 1', 'Confirming delete must call removeReview');
    assert.equal(await evaluate('window.seriesReviewActions.removed[0].reviewId'), 'r_own_s1');
  } finally {
    await evaluate('window.restoreSeriesReviewFixture()');
  }
  console.log('PASS ReviewSection TV season/episode target selector, prefill, locked card edit and external ConfirmDialog delete');

  // Verify tablet proportional downscale (768px-1199.98px) shrinks root, cards, headings and landscape hero without touching mobile or desktop
  await viewport(1440, 900);
  await evaluate('window.mountMoviesRetryAndRevisit()');
  await until('!document.querySelector(".cameos-loading-screen") && Boolean(document.querySelector(".trending-card-active")) && Boolean(document.querySelector(".media-carousel-item"))', 'Movies must render for desktop vs tablet scaling check');
  try {
    const readScaleMetrics = `(() => ({
      rootFont: parseFloat(getComputedStyle(document.documentElement).fontSize),
      cardWidth: document.querySelector('.media-carousel-item')?.getBoundingClientRect().width || 0,
      titleFont: parseFloat(getComputedStyle(document.querySelector('.media-carousel-title')).fontSize),
      heroHeight: document.querySelector('.trending-card-active')?.getBoundingClientRect().height || 0
    }))()`;
    const desktopScale = await evaluate(readScaleMetrics);
    assert.equal(desktopScale.rootFont, 16, 'Desktop (>=1200px fine pointer) must keep 16px root font size');

    await viewport(1080, 720);
    await sleep(100);
    const tabletLandscapeScale = await evaluate(readScaleMetrics);
    assert.equal(tabletLandscapeScale.rootFont, 13.5, 'Tablet landscape (1080x720) must apply 84.375% (13.5px) root font size');
    assert.ok(tabletLandscapeScale.cardWidth < desktopScale.cardWidth - 15, `Tablet media cards must scale below desktop (${tabletLandscapeScale.cardWidth} vs ${desktopScale.cardWidth})`);
    assert.ok(tabletLandscapeScale.titleFont < desktopScale.titleFont - 3, `Tablet carousel headings must scale below desktop (${tabletLandscapeScale.titleFont} vs ${desktopScale.titleFont})`);
    assert.ok(tabletLandscapeScale.heroHeight <= 720 * 0.44 + 2, `Tablet landscape hero card must respect 44dvh cap (got ${tabletLandscapeScale.heroHeight}px)`);

    await viewport(375, 812);
    await sleep(100);
    const mobileScale = await evaluate(readScaleMetrics);
    assert.equal(mobileScale.rootFont, 16, 'Mobile (<768px) must keep 16px root font size untouched');
  } finally {
    await evaluate('window.restoreMoviesEdge()');
  }
  console.log('PASS tablet proportional downscale shrinks text, cards and landscape hero while preserving mobile and desktop scales');

  if (process.argv.includes('--live')) {
    const moviePages = new Set();
    const personPages = new Set();
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.method !== 'Network.requestWillBeSent') return;
      const url = new URL(message.params.request.url);
      if (url.hostname === 'api.themoviedb.org' && url.pathname === '/3/search/movie') moviePages.add(Number(url.searchParams.get('page')));
      if (url.hostname === 'api.themoviedb.org' && url.pathname === '/3/search/person') personPages.add(Number(url.searchParams.get('page')));
    });
    await send('Network.enable');
    await viewport(2048);
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/Cameos/search?q=transform&filter=title` });
    await until(`document.querySelectorAll('main .media-carousel:first-child .media-carousel-item').length > 0 && !document.querySelector('main .carousel-loading')`, 'Live search must load initial results');
    await sleep(500);
    const live = await evaluate(`(()=>{const track=document.querySelector('main .media-carousel-track');const cards=[...track.children];return {count:cards.length,available:track.clientWidth,occupied:cards.at(-1).getBoundingClientRect().right-cards[0].getBoundingClientRect().left,scrollLeft:track.scrollLeft,ids:cards.map(card=>card.querySelector('a')?.getAttribute('href'))};})()`);
    assert.equal(live.scrollLeft, 0);
    assert.equal(new Set(live.ids).size, live.ids.length);
    console.log('PASS live transform search: ' + JSON.stringify({ ...live, ids: undefined, moviePages: [...moviePages] }));

    await send('Page.navigate', { url: `http://127.0.0.1:${port}/Cameos/search?q=chris&filter=all` });
    const directorSnapshot = `(()=>{const track=document.querySelector('main section:has(h2[title="Registi"]) .cast-carousel-track');if(!track)return null;const cards=[...track.children];const style=getComputedStyle(track);return {count:cards.length,available:track.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0),occupied:cards.at(-1).getBoundingClientRect().right-cards[0].getBoundingClientRect().left,scrollLeft:track.scrollLeft,ids:cards.map(card=>card.querySelector('a')?.getAttribute('href'))};})()`;
    await until(`(()=>{const state=${directorSnapshot};return state && state.count > 0;})()`, 'Live director carousel must render initial page');
    await sleep(500);
    const directors = await evaluate(directorSnapshot);
    assert.equal(directors.scrollLeft, 0);
    assert.equal(new Set(directors.ids).size, directors.ids.length);
    assert.equal(await evaluate(`document.querySelectorAll('main .cast-card-character, main .cast-card-roles-toggle').length`), 0);
    console.log('PASS live chris directors: ' + JSON.stringify({ ...directors, ids: undefined, personPages: [...personPages] }));

    await evaluate(`document.querySelector('main section:has(h2[title="Registi"]) .carousel-navigation button:last-child').click()`);
    await until(`(()=>{const state=${directorSnapshot};return state && state.count > ${directors.count};})()`, 'The live director next click must load the next page');
    await sleep(500);
    const nextDirectors = await evaluate(directorSnapshot);
    console.log('PASS live director first next click: ' + JSON.stringify({ count: nextDirectors.count, scrollLeft: nextDirectors.scrollLeft, available: nextDirectors.available }));
  }
} finally {
  if (socket?.readyState === WebSocket.OPEN) socket.close();
  if (chrome?.pid) {
    chrome.kill();
    await Promise.race([new Promise(resolve => { chrome.once('exit', resolve); }), sleep(2000)]);
  }
  await server.close();
  // Remove only the unique test profile created above, within the OS temporary directory.
  assert.equal(resolvePath(profile, '..'), resolvePath(tmpdir()));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
}
