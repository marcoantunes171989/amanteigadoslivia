import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../store-hours.js';

const Hours = globalThis.AmanteigadosStoreHours;

const week = {
  seg: [{ abre: '09:00', fecha: '18:00' }],
  ter: [{ abre: '09:00', fecha: '18:00' }],
  qua: [{ abre: '09:00', fecha: '18:00' }],
  qui: [{ abre: '09:00', fecha: '18:00' }],
  sex: [{ abre: '09:00', fecha: '18:00' }],
  sab: [{ abre: '22:00', fecha: '02:00' }],
  dom: [],
};

// Horário de Brasília = UTC-3. 2026-11-18 é quarta-feira.
const at = (iso) => new Date(iso);

test('aberto dentro do horário', () => {
  const s = Hours.computeStatus(week, 'auto', at('2026-11-18T13:00:00Z')); // qua 10:00
  assert.equal(s.open, true);
  assert.equal(s.label, 'Aberto até 18h');
});

test('fechado antes de abrir mostra a abertura de hoje', () => {
  const s = Hours.computeStatus(week, 'auto', at('2026-11-18T10:00:00Z')); // qua 07:00
  assert.equal(s.open, false);
  assert.equal(s.label, 'Fechado · abre hoje às 9h');
});

test('fechado depois de fechar mostra a abertura de amanhã', () => {
  const s = Hours.computeStatus(week, 'auto', at('2026-11-18T22:00:00Z')); // qua 19:00
  assert.equal(s.open, false);
  assert.equal(s.label, 'Fechado · abre amanhã às 9h');
});

test('domingo fechado aponta segunda como amanhã', () => {
  const s = Hours.computeStatus(week, 'auto', at('2026-11-22T15:00:00Z')); // dom 12:00
  assert.equal(s.open, false);
  assert.equal(s.label, 'Fechado · abre amanhã às 9h');
});

test('próxima abertura distante usa o nome do dia', () => {
  const soSegunda = { seg: [{ abre: '09:00', fecha: '18:00' }] };
  const s = Hours.computeStatus(soSegunda, 'auto', at('2026-11-18T13:00:00Z')); // qua 10:00
  assert.equal(s.label, 'Fechado · abre segunda às 9h');
});

test('intervalo que atravessa a meia-noite segue aberto na madrugada', () => {
  const sab2330 = Hours.computeStatus(week, 'auto', at('2026-11-22T02:30:00Z')); // sáb 23:30 (21/11 SP)
  assert.equal(sab2330.open, true);
  const dom0100 = Hours.computeStatus(week, 'auto', at('2026-11-22T04:00:00Z')); // dom 01:00
  assert.equal(dom0100.open, true);
  assert.equal(dom0100.label, 'Aberto até 2h');
  const dom0300 = Hours.computeStatus(week, 'auto', at('2026-11-22T06:00:00Z')); // dom 03:00
  assert.equal(dom0300.open, false);
});

test('modo manual vence o horário', () => {
  assert.equal(Hours.computeStatus(week, 'fechado', at('2026-11-18T13:00:00Z')).open, false);
  assert.equal(Hours.computeStatus({}, 'aberto').open, true);
});

test('sem horário e modo automático não exibe status', () => {
  assert.equal(Hours.computeStatus({}, 'auto').configured, false);
  assert.equal(Hours.computeStatus(null, undefined).configured, false);
});

test('weekSummary agrupa dias com o mesmo horário', () => {
  const rows = Hours.weekSummary(week);
  assert.equal(rows[0].dias, 'Seg a Sex');
  assert.equal(rows[0].texto, '9h às 18h');
  assert.equal(rows[1].dias, 'Sáb');
  assert.equal(rows[2].texto, 'Fechado');
});
