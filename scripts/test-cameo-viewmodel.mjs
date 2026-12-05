import assert from 'node:assert/strict';
import test from 'node:test';
import { BaseViewModel } from '../src/viewmodel/BaseViewModel.js';
import { MediaCatalogViewModel } from '../src/viewmodel/MediaCatalogViewModel.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';

function fixture() {
    const calls = [];
    const movies = [
        { id: 1, mediaId: 10, mediaType: 'movie', popularity: 5 },
        { id: 2, mediaId: 20, mediaType: 'movie', popularity: 3 }
    ];
    const tv = [{ id: 3, mediaId: 30, mediaType: 'tv', popularity: 9 }];
    const vm = new CameoViewModel({
        async getActorMovieCameos(params) { calls.push({ type: 'movie', ...params }); return movies; },
        async getActorCareerCameos(params) { calls.push({ type: 'tv', ...params }); return tv; }
    });
    return { vm, calls, movies, tv };
}

test('CameoViewModel extends BaseViewModel directly without catalog pagination bloat', () => {
    const { vm } = fixture();
    assert.ok(vm instanceof BaseViewModel);
    assert.equal(vm instanceof MediaCatalogViewModel, false);
    assert.deepEqual(vm.state.actorCameos, []);
});

test('loadActorCameos accepts positional IDs, object options and sorts combined movie/TV cameos by popularity', async () => {
    const { vm, calls, movies, tv } = fixture();
    assert.deepEqual(await vm.loadActorCameos(42, 'en-US'), [tv[0], ...movies]);
    assert.deepEqual(await vm.loadActorCameos({ personId: '42', language: 'en-US', force: true }), [tv[0], ...movies]);
    assert.equal(calls.length, 4);
    assert.ok(calls.every((call) => String(call.personId) === '42' && call.language === 'en-US'));
    assert.equal(calls[2].force, true);
    assert.equal(calls[3].force, true);
    assert.deepEqual(vm.state.actorCameos, [tv[0], ...movies]);
});

test('loadActorCameos ignores falsy personId and remains resilient to partial movie/TV failures', async () => {
    const { vm, calls } = fixture();
    assert.deepEqual(await vm.loadActorCameos(''), []);
    assert.equal(calls.length, 0);

    const partialVm = new CameoViewModel({
        async getActorMovieCameos() { throw new Error('movie endpoint down'); },
        async getActorCareerCameos() { return [{ id: 3, mediaId: 30, mediaType: 'tv', popularity: 9 }]; }
    });
    const partial = await partialVm.loadActorCameos(42);
    assert.equal(partial.length, 1);
    assert.equal(partialVm.state.error, null);

    const failingVm = new CameoViewModel({
        async getActorMovieCameos() { throw new Error('offline'); },
        async getActorCareerCameos() { throw new Error('offline'); }
    });
    assert.equal(await failingVm.loadActorCameos(42), null);
    assert.equal(failingVm.state.error, 'offline');
});
