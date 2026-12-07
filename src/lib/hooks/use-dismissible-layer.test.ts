import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isOutsideDismissibleLayer } from './use-dismissible-layer.ts';

describe('isOutsideDismissibleLayer', () => {
  it('treats clicks inside a portaled panel as inside', () => {
    const trigger = {} as EventTarget;
    const panel = {} as EventTarget;
    const buttonInsidePortal = {} as EventTarget;
    const docBody = {} as EventTarget;

    assert.equal(
      isOutsideDismissibleLayer({
        path: [buttonInsidePortal, panel, docBody],
        trigger,
        panel,
      }),
      false
    );
  });

  it('treats clicks on the trigger as inside', () => {
    const trigger = {} as EventTarget;
    const panel = {} as EventTarget;
    const iconInsideTrigger = {} as EventTarget;

    assert.equal(
      isOutsideDismissibleLayer({
        path: [iconInsideTrigger, trigger],
        trigger,
        panel,
      }),
      false
    );
  });

  it('returns true for clicks outside both trigger and panel', () => {
    const trigger = {} as EventTarget;
    const panel = {} as EventTarget;
    const outsideEl = {} as EventTarget;

    assert.equal(
      isOutsideDismissibleLayer({
        path: [outsideEl],
        trigger,
        panel,
      }),
      true
    );
  });
});
