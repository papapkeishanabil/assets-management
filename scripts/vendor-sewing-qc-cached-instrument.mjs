// Evaluate the post-migration snapshot once; every original comparison remains enforced.
import assert from 'node:assert/strict';
import {instrument,snapshotSql} from './vendor-sewing-qc-release-checks.mjs';
export function cachedInstrument(before,options={}){
 const original=instrument(before,options),start=original.indexOf('DO $sewing_post$ BEGIN IF');
 assert.ok(start>0);
 const needle=`FROM (SELECT (${snapshotSql}) s) input`,tail=original.slice(start);
 assert.equal(tail.split(needle).length,2,'Only the postcheck snapshot may be cached');
 const cached=tail.replace(needle,'FROM (SELECT (SELECT sewing_after_snapshot) s) input')
  .replace('DO $sewing_post$ BEGIN IF',`DO $sewing_post$ DECLARE sewing_after_snapshot jsonb; BEGIN sewing_after_snapshot:=(${snapshotSql}); IF`);
 return original.slice(0,start).replace('BEGIN;','BEGIN;SET LOCAL jit=off;')+cached;
}
