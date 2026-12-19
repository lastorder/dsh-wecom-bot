import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createModelService } from '../dist/host/models.js';
import { fakeModelCatalog } from './helpers.js';

const selectModel = async request => ({ selected: request });

test('the model catalog comes from DSH modelController', async () => {
  const models = createModelService({
    sessionController: { selectModel },
    modelController: () => ({ async catalog() { return fakeModelCatalog; } }),
  });
  const view = await models.load();
  assert.deepEqual(view.choices.map(choice => choice.model), ['deepseek-chat', 'deepseek-reasoner']);
  assert.deepEqual(view.choices[1].efforts.map(effort => effort.id), ['low', 'high']);
});

test('older DSH answers the catalog through sessionController.modelCatalog', async () => {
  const models = createModelService({
    sessionController: { selectModel, async modelCatalog() { return fakeModelCatalog; } },
    modelController: () => undefined,
  });
  assert.equal((await models.load()).choices.length, 2);
});

test('no catalog source is an error, not an empty list', async () => {
  const models = createModelService({ sessionController: { selectModel } });
  await assert.rejects(models.load(), /模型列表/);
});
