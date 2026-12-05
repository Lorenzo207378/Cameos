import assert from 'node:assert/strict';
import test from 'node:test';
import { MovieViewModel } from '../src/viewmodel/movies/MovieViewModel.js';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';

function deferred() {
  let resolve;
  const promise = new Promise(yes => {resolve=yes;});
  return {promise,resolve};
}

for (const [kind,ViewModel,load,trending,upcoming] of [
  ['movie',MovieViewModel,'loadFilmsFeed','getTrendingMovies','getUpcomingMovies'],
  ['series',SeriesViewModel,'loadSeriesFeed','getTrendingSeries','getUpcomingSeries']
]) {
  test(`${kind}: an obsolete feed cannot mark the newer feed ready`,async () => {
    const old=deferred(),latest=deferred();
    let requests=0;
    const vm=new ViewModel({
      [trending]:() => ++requests === 1 ? old.promise : latest.promise,
      [upcoming]:async () => ({results:[],total_pages:1})
    });
    const a=vm[load]({categories:[]});
    const b=vm[load]({categories:[],force:true});
    old.resolve({results:[]});
    await a;
    assert.equal(vm.state.feedLoaded,false);
    assert.equal(vm.state.loading,true);
    latest.resolve({results:[]});
    await b;
    assert.equal(vm.state.feedLoaded,true);
    assert.equal(vm.state.loading,false);
  });
}

test('combined actor cameos retain movie and TV cameos with the same numeric media ID', async () => {
  const cameo = { id: 42, mediaId: 7, character: 'Self' };
  const vm = new CameoViewModel({
    getActorMovieCameos: async () => [{ ...cameo, mediaType: 'movie' }],
    getActorCareerCameos: async () => [{ ...cameo, mediaType: 'tv' }]
  });
  await vm.loadActorCameos({ personId: 42 });
  assert.deepEqual(vm.state.actorCameos.map(item => item.mediaType), ['movie', 'tv']);
});

test('loadActorCameos: changing person ignores obsolete results', async () => {
  const old = deferred(), latest = deferred();
  const fetchActor = ({ personId }) => personId === 1 ? old.promise : latest.promise;
  const vm = new CameoViewModel({ getActorMovieCameos: fetchActor, getActorCareerCameos: fetchActor });
  const a = vm.loadActorCameos(1);
  const b = vm.loadActorCameos(2);
  latest.resolve([{ id: 2, mediaId: 20 }]);
  await b;
  old.resolve([{ id: 1, mediaId: 10 }]);
  await a;
  assert.deepEqual(vm.state.actorCameos, [{ id: 2, mediaId: 20 }]);
});
