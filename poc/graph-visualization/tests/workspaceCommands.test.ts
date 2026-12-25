import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workspaceCommands } from '../src/react-flow/workspaceCommands.ts';

function setup(state = {}) {
  const calls: string[] = [];
  const commands = workspaceCommands({ annotationMode: false, blocked: false, locked: false, dirty: true, ...state }, {
    save: () => calls.push('save'), focusForm: name => calls.push(name),
    arrange: name => calls.push(name), fit: () => calls.push('fit'), reset: () => calls.push('reset'),
  });
  return { calls, commands };
}
test('shared command callbacks delegate exactly once to existing owners', () => {
  const { calls, commands } = setup();
  Object.values(commands).forEach(command => command.run());
  assert.deepEqual(calls, ['save', 'createNode', 'createEdge', 'grid', 'circle', 'dagre', 'fit', 'reset']);
});
for (const state of [{ blocked: true }, { locked: true }, { annotationMode: true }]) {
  test(`command availability and execution guards: ${JSON.stringify(state)}`, () => {
    const { calls, commands } = setup(state);
    for (const name of ['createNode', 'createEdge', 'grid', 'circle', 'dagre'] as const) {
      assert.equal(commands[name].enabled, false); commands[name].run();
    }
    assert.deepEqual(calls, []);
    commands.fit.run(); assert.deepEqual(calls, ['fit']);
    assert.equal(commands.save.enabled, Boolean(state.annotationMode));
    assert.equal(commands.reset.enabled, !state.annotationMode);
  });
}
test('clean workspace cannot save; Fit never invokes persistence or arrangement', () => {
  const { commands, calls } = setup({ dirty: false });
  assert.equal(commands.save.enabled, false); commands.save.run(); commands.fit.run();
  assert.deepEqual(calls, ['fit']);
});

test("known node limit disables the shared New Node command without blocking edge creation", () => {
  const focused: string[] = [];
  const commands = workspaceCommands({
    annotationMode: false, blocked: false, locked: false, dirty: true, nodeLimitReason: "Free node limit reached",
  }, {
    save() {}, focusForm: form => focused.push(form), arrange() {}, fit() {}, reset() {},
  });
  assert.equal(commands.createNode.enabled, false);
  commands.createNode.run();
  commands.createEdge.run();
  assert.deepEqual(focused, ["createEdge"]);
});

test('layout Save runs only for dirty work outside an editor or pending request', () => {
  for (const state of [{ dirty: false }, { blocked: true }, { saveProtected: true }, { locked: true }]) {
    const { commands, calls } = setup(state);
    commands.save.run();
    assert.deepEqual(calls, []);
  }
  const { commands, calls } = setup({ dirty: true });
  commands.save.run();
  assert.deepEqual(calls, ['save']);
});
