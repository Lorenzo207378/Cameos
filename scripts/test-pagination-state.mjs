import assert from 'node:assert/strict';
import test from 'node:test';
import { MovieViewModel } from '../src/viewmodel/movies/MovieViewModel.js';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes,no) => { resolve=yes; reject=no; });
  return {promise,resolve,reject};
}

for (const [kind,ViewModel,method,repositoryMethod,category,mapProp] of [
  ['movie',MovieViewModel,'loadMoviesFromCategory','getMoviesByCategory','action','categoryMovies'],
  ['series',SeriesViewModel,'loadSeriesFromCategory','getSeriesByCategory','actionAdventure','categorySeries']
]) {
  test(`${kind}: refreshing a category discards an older append and resets its page count`, async () => {
    const append = deferred();
    let calls=0;
    const vm = new ViewModel({[repositoryMethod]:async () => {
      calls++;
      if (calls === 2) return append.promise;
      return {results:[{id:calls === 1 ? 1 : 100}],total_pages:calls === 1 ? 10 : 1};
    }});
    await vm[method](category);
    const old = vm[method](category,{append:true});
    await vm[method](category);
    append.resolve({results:[{id:2}],total_pages:10});
    await old;
    assert.deepEqual(vm.state[mapProp][category],[{id:100}]);
    assert.equal(vm.state.categoryPagination[category].page,1);
    assert.equal(vm.state.categoryPagination[category].totalPages,1);
    assert.equal(vm.state.categoryPagination[category].hasMore,false);
  });

  test(`${kind}: appending waits for an initial category request`, async () => {
    const initial=deferred();
    let calls=0;
    const vm=new ViewModel({[repositoryMethod]:async () => {calls++;return initial.promise;}});
    const pending=vm[method](category);
    const append=vm[method](category,{append:true});
    initial.resolve({results:[{id:1}],total_pages:2});
    await Promise.all([pending,append]);
    assert.equal(calls,1);
    assert.equal(vm.state.categoryPagination[category].loading,false);
    assert.equal(vm.state.categoryPagination[category].loadingMore,false);
  });

  test(`${kind}: an initial failure settles category state and a retry can recover`, async () => {
    let failing=true;
    const vm=new ViewModel({[repositoryMethod]:async () => {
      if (failing) throw new Error('Category unavailable');
      return {results:[{id:1}],total_pages:1};
    }});
    await vm[method](category);
    assert.equal(vm.state.categoryPagination[category]?.loading,false);
    assert.equal(vm.state.categoryPagination[category]?.error,'Category unavailable');
    assert.equal(vm.state.loading,false);
    failing=false;
    await vm[method](category);
    assert.equal(vm.state.categoryPagination[category].error,null);
    assert.deepEqual(vm.state[mapProp][category],[{id:1}]);
  });

  test(`${kind}: cold-load failure keeps page:0/hasMore:false and blocks append from skipping page 1`, async () => {
    const requestedPages = [];
    let failOnce = true;
    const vm = new ViewModel({[repositoryMethod]:async (_cat, { page }) => {
      requestedPages.push(page);
      if (failOnce) { failOnce = false; throw new Error('Cold offline'); }
      return {page, results:[{id:page}], total_pages:3};
    }});
    await vm[method](category, { language: 'it-IT' });
    assert.equal(vm.state.categoryPagination[category].page, 0);
    assert.equal(vm.state.categoryPagination[category].totalPages, 0);
    assert.equal(vm.state.categoryPagination[category].hasMore, false);
    assert.equal(vm.state.categoryPagination[category].error, 'Cold offline');
    await vm[method](category, { append: true, language: 'it-IT' });
    assert.deepEqual(requestedPages, [1], 'Append after failed cold load must not skip page 1');
  });

  test(`${kind}: append rejects mismatched language and normalizes short language tags`, async () => {
    const calls = [];
    const vm = new ViewModel({[repositoryMethod]:async (_cat, { page, language }) => {
      calls.push({ page, language });
      return { page, results: [{ id: page * 10 + (language === 'it-IT' ? 1 : 2) }], total_pages: 5 };
    }}, { language: 'it-IT' });
    await vm[method](category, { language: 'it' });
    assert.equal(vm.state.categoryPagination[category].language, 'it-IT');
    await vm[method](category, { append: true, language: 'en-US' });
    assert.equal(calls.length, 1, 'Cross-language append must be ignored rather than mixing IT and EN items');
    assert.equal(vm.state.categoryPagination[category].language, 'it-IT');
    assert.equal(vm.state[mapProp][category].length, 1);
  });
}
