import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiService } from '../src/service/ApiService.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { SeriesBackend } from '../src/backend/series/SeriesBackend.js';
import { PersonBackend } from '../src/backend/person/PersonBackend.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { PersonRepository } from '../src/repository/person/PersonRepository.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';
import { Person } from '../src/models/Person.js';

const actor = {id:7,name:'Full credits',character:'Guest'};

test('explicit no-credits requests reach TMDB without falling back to default credits', async () => {
 const api = new ApiService({apiKey:'0'.repeat(32)});
 const urls=[];
 api._performFetch=async url=>{urls.push(new URL(url));return {ok:true,status:200,json:async()=>({id:1,name:'Media',title:'Media',credits:{cast:[]}})}};
 for(const [backend,method,params,flag] of [
  [new MovieBackend(api),'getMovieDetails',{movieId:1},'appendCredits'],
  [new SeriesBackend(api),'getSeriesDetails',{seriesId:1},'appendAggregateCredits'],
  [new SeriesBackend(api),'getSeasonDetails',{seriesId:1,seasonNumber:0},'appendAggregateCredits'],
  [new SeriesBackend(api),'getEpisodeDetails',{seriesId:1,seasonNumber:0,episodeNumber:1},'appendCredits'],
  [new PersonBackend(api),'getPersonProfile',{personId:1},'appendCredits']
 ]) {
  urls.length=0;
  await backend[method]({...params,[flag]:false});
  assert.equal(urls.length,1);
  const expected=['getMovieDetails','getSeriesDetails','getSeasonDetails'].includes(method)?'images':null;
  assert.ok(urls.every(u=>u.searchParams.get('append_to_response')===expected), method);
  urls.length=0;
  await backend[method](params);
  assert.ok(urls.every(u=>u.searchParams.get('append_to_response').includes('credits')));
 }
});

for(const kind of ['movie','series','season','episode','person']) {
 test(`${kind}: single-key cache honors freshness-first policy, upgrades basic to full, and protects fresh full records`, async()=>{
  const storage=new IndexedDBService();
  const method={movie:'getMovieDetails',series:'getSeriesDetails',season:'getSeasonDetails',episode:'getEpisodeDetails',person:'getPersonProfile'}[kind];
  const flag=['series','season'].includes(kind)?'appendAggregateCredits':'appendCredits';
  const model={movie:Movie,series:Series,season:Season,episode:Episode,person:Person}[kind];
  const params={movieId:1,seriesId:1,seasonNumber:0,episodeNumber:1,personId:1,language:'en-US'};
  const store={movie:STORES.MOVIES,series:STORES.SERIES,season:STORES.SEASONS,episode:STORES.EPISODES,person:STORES.PERSONS}[kind];
  let calls=0;
  const backend={ [method]:async p=>{
   calls++;
   const full=p[flag]!==false;
   return new model({id:1,...params,name:full?'Full':'Basic',title:full?'Full':'Basic',status:'Released',runtime:90,
    cast:full?[actor]:[],episodes:full?[{id:8,episode_number:1,name:'Full episode'}]:[],movie_credits:full?{cast:[actor],crew:[]}:null});
  }};
  const repo=kind==='movie'?new MovieRepository(backend,storage):kind==='person'?new PersonRepository(backend,storage):new SeriesRepository(backend,storage);

  // 1. Fresh full record satisfies both full and basic requests with 0 extra calls.
  const full=await repo[method](params);
  await repo[method](params);
  const reused=await repo[method]({...params,[flag]:false});
  assert.equal(calls,1);
  assert.equal((await storage.getAll(store)).length,1);
  if(kind==='person')assert.deepEqual(reused.movieCredits,full.movieCredits);
  else if(kind==='season')assert.equal(reused.episodes[0].name,'Full episode');
  else assert.equal(reused.cast[0].name,'Full credits');

  // 2. Expired full record is replaced by a fresh basic fetch on the same single key; next basic hits cache.
  const [mainRecord]=await storage.getAll(store);
  await storage.put(store,{...mainRecord,cachedAt:Date.now()-10*60*1000});
  const refreshedBasic=await repo[method]({...params,[flag]:false});
  assert.equal(calls,2);
  assert.equal(refreshedBasic.title || refreshedBasic.name,'Basic');
  const afterBasic=await storage.getAll(store);
  assert.equal(afterBasic.length,1);
  assert.equal(afterBasic[0].isComplete,false);
  const cachedBasic=await repo[method]({...params,[flag]:false});
  assert.equal(calls,2);
  assert.equal(cachedBasic.title || cachedBasic.name,'Basic');

  // 3. Fresh basic record triggers a remote fetch when full details are requested and upgrades to isComplete: true.
  const upgraded=await repo[method](params);
  assert.equal(calls,3);
  const afterUpgrade=await storage.getAll(store);
  assert.equal(afterUpgrade.length,1);
  assert.equal(afterUpgrade[0].isComplete,true);
  if(kind==='person')assert.deepEqual(upgraded.movieCredits,full.movieCredits);
  else if(kind==='season')assert.equal(upgraded.episodes[0].name,'Full episode');
  else assert.equal(upgraded.cast[0].name,'Full credits');

  // 4. Cross-language isolation: en-US cache must never satisfy it-IT basic request.
  await repo[method]({...params,language:'it-IT',[flag]:false});
  assert.equal(calls,4);
  assert.equal((await storage.getAll(store)).length,2);

  // 5. Offline full request returns the complete record in the requested language.
  repo.setOnlineOverride(false);
  const offline=await repo[method](params);
  if(kind==='person')assert.deepEqual(offline.movieCredits,full.movieCredits);
  else if(kind==='season')assert.equal(offline.episodes[0].name,'Full episode');
  else assert.equal(offline.cast[0].name,'Full credits');
  assert.equal(calls,4);
 });
}

test('concurrent slow basic fetch cannot overwrite a fresh full detail record saved in the meantime', async () => {
 const storage = new IndexedDBService();
 let releaseBasic;
 const basicGate = new Promise((resolve) => { releaseBasic = resolve; });
 const repo = new MovieRepository({
  getMovieDetails: async ({ appendCredits }) => {
   if (appendCredits === false) {
    await basicGate;
    return new Movie({ id: 1, title: 'Basic', cast: [] });
   }
   return new Movie({ id: 1, title: 'Full', cast: [actor] });
  }
 }, storage);
 const basicReq = repo.getMovieDetails({ movieId: 1, language: 'en-US', appendCredits: false });
 await repo.getMovieDetails({ movieId: 1, language: 'en-US', appendCredits: true });
 releaseBasic();
 await basicReq;
 const records = await storage.getAll(STORES.MOVIES);
 assert.equal(records.length, 1);
 assert.equal(records[0].isComplete, true);
 assert.equal(records[0].data.cast[0].name, 'Full credits');
});

test('movie and series: basic requests reuse fresh carousel/list summaries that only carry updatedAt', async () => {
 for (const kind of ['movie', 'series']) {
  const storage = new IndexedDBService();
  const Model = kind === 'movie' ? Movie : Series;
  const Repository = kind === 'movie' ? MovieRepository : SeriesRepository;
  const listMethod = kind === 'movie' ? 'getTrendingMovies' : 'getTrendingSeries';
  const details = kind === 'movie' ? 'getMovieDetails' : 'getSeriesDetails';
  const flag = kind === 'movie' ? 'appendCredits' : 'appendAggregateCredits';
  let detailCalls = 0;
  const repo = new Repository({
   [listMethod]: async () => ({ page: 1, total_pages: 1, results: [new Model({ id: 1, title: 'List', name: 'List' })] }),
   [details]: async () => { detailCalls++; return new Model({ id: 1, title: 'Remote', name: 'Remote' }); }
  }, storage);
  await repo[listMethod]({ language: 'it-IT' });
  const basic = await repo[details]({ movieId: 1, seriesId: 1, language: 'it-IT', [flag]: false });
  assert.equal(detailCalls, 0);
  assert.equal(basic.title || basic.name, 'List');
  await repo[details]({ movieId: 1, seriesId: 1, language: 'en-US', [flag]: false });
  assert.equal(detailCalls, 1);
 }
});

test('episode TTL does not reuse basic details for a full request and season refresh cannot overwrite full episode cache',async()=>{
 let calls=0;
 const storage=new IndexedDBService();
 const repo=new SeriesRepository({
  getEpisodeDetails:async params=>{calls++;return new Episode({id:1,...params,runtime:45,cast:params.appendCredits===false?[]:[actor]})},
  getSeasonDetails:async params=>new Season({...params,episodes:[{id:1,episodeNumber:1,runtime:20}]})
 },storage);
 const params={seriesId:1,seasonNumber:0,episodeNumber:1,language:'en-US'};
 await repo.getEpisodeDetails({...params,appendCredits:false});
 assert.equal((await repo.getEpisodeDetails(params)).cast[0].name,'Full credits');
 assert.equal(calls,2);
 await repo.getSeasonDetails(params);
 const cached=await repo.getEpisodeDetails(params);
 assert.equal(cached.runtime,45);
 assert.equal(cached.cast[0].name,'Full credits');
 repo.setOnlineOverride(false);
 assert.equal((await repo.getEpisodeDetails(params)).runtime,45);
});

test('list completeness heuristics cannot overwrite detail credits',async()=>{
 const storage=new IndexedDBService();
 const repo=new MovieRepository({
  getMovieDetails:async()=>new Movie({id:1,title:'Full',status:'Released',runtime:90,cast:[actor]}),
  getTrendingMovies:async()=>({page:1,total_pages:1,results:[new Movie({id:1,title:'List',status:'Released',runtime:90})]})
 },storage);
 await repo.getMovieDetails({movieId:1,language:'en-US'});
 const list=await repo.getTrendingMovies({language:'en-US'});
 assert.equal(list.results[0].runtime,90,'technical details alone are not a guarantee of credits');
 repo.setOnlineOverride(false);
 assert.equal((await repo.getMovieDetails({movieId:1,language:'en-US'})).cast[0].name,'Full credits');
});

for (const kind of ['movie', 'series']) {
 test(`${kind}: a delayed list write cannot replace details saved by a concurrent request`, async () => {
  const storage = new IndexedDBService();
  const Model = kind === 'movie' ? Movie : Series;
  const store = kind === 'movie' ? STORES.MOVIES : STORES.SERIES;
  const listMethod = kind === 'movie' ? 'getTrendingMovies' : 'getTrendingSeries';
  const details = kind === 'movie' ? 'getMovieDetails' : 'getSeriesDetails';
  const Repository = kind === 'movie' ? MovieRepository : SeriesRepository;
  const params = { movieId: 1, seriesId: 1, language: 'en-US' };
  let startWrite;
  let finishWrite;
  const started = new Promise(resolve => { startWrite = resolve; });
  const gate = new Promise(resolve => { finishWrite = resolve; });
  const originalPutMany = storage.putMany.bind(storage);
  storage.putMany = async (storeName, ...args) => {
   if (storeName === store) { startWrite(); await gate; }
   return originalPutMany(storeName, ...args);
  };
  const repo = new Repository({
   [listMethod]: async () => ({page:1,total_pages:1,results:[new Model({id:1,title:'List',name:'List'})]}),
   [details]: async () => new Model({id:1,title:'Full',name:'Full',cast:[actor]})
  }, storage);
  const listRequest = repo[listMethod](params);
  await started;
  await repo[details](params);
  finishWrite();
  await listRequest;
  repo.setOnlineOverride(false);
  const offline = await repo[details](params);
  assert.equal(offline.cast[0]?.name, 'Full credits');
  assert.equal((await storage.getAll(store))[0].isComplete, true);
 });

 test(`${kind}: offline details stay strictly isolated by language without cross-language fallback`, async () => {
  const storage = new IndexedDBService();
  const Model = kind === 'movie' ? Movie : Series;
  const Repository = kind === 'movie' ? MovieRepository : SeriesRepository;
  const listMethod = kind === 'movie' ? 'getTrendingMovies' : 'getTrendingSeries';
  const details = kind === 'movie' ? 'getMovieDetails' : 'getSeriesDetails';
  const repo = new Repository({
   [listMethod]: async ({ language }) => ({
    page: 1, total_pages: 1,
    results: [new Model({ id: 1, title: `List ${language}`, name: `List ${language}` })]
   }),
   [details]: async ({ language }) => new Model({
    id: 1, title: `Full ${language}`, name: `Full ${language}`, cast: [actor]
   })
  }, storage);
  const params = { movieId: 1, seriesId: 1 };

  // Full detail cached in en-US; only list summary cached in it-IT
  await repo[details]({ ...params, language: 'en-US' });
  await repo[listMethod]({ language: 'it-IT' });
  repo.setOnlineOverride(false);

  // Offline in it-IT must return the it-IT summary (never mix in the en-US detail)
  const offlineIt = await repo[details]({ ...params, language: 'it-IT' });
  assert.equal(offlineIt.title || offlineIt.name, 'List it-IT');
  assert.equal(offlineIt.cast.length, 0);

  // Offline in en-US returns the full en-US record
  const offlineEn = await repo[details]({ ...params, language: 'en-US' });
  assert.equal(offlineEn.cast[0]?.name, 'Full credits');

  // Offline in a language never cached rejects cleanly
  await assert.rejects(
   () => repo[details]({ ...params, language: 'fr-FR' }),
   /Connettività assente/
  );
 });
}
