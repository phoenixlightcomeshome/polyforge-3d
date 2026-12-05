import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateWeiand7136HeightAudit,
  SBC_FIRING_ORDER,
  simulateAirflowAndFuel,
  simulateBearingThermalAndOil,
  simulateCoolantCircuit,
} from './engineThermalFlow';

test('Weiand #7136 stack height flags 0.0508 in discrepancy without overwriting 12.763277 in apex', () => {
  const audit = evaluateWeiand7136HeightAudit();
  assert.equal(audit.deckHeightIn, 9.025);
  assert.equal(audit.weiand7136HeightIn, 3.6875);
  assert.equal(audit.summedStackHeightIn, 12.7125);
  assert.equal(audit.derivedDeckApexIn, 12.763277);
  assert.equal(audit.discrepancyIn, 0.0508);
  assert.equal(audit.provenance, "NEEDING RAY'S MEASUREMENT");
});

test('Coolant path shows chamber/exhaust hot spots cooling toward thermostat outlet and scales flow with RPM', () => {
  const idle = simulateCoolantCircuit({ rpm: 800, loadPct: 25 });
  const wot = simulateCoolantCircuit({ rpm: 5500, loadPct: 90 });

  assert.ok(wot.flowGpm > idle.flowGpm, 'Higher RPM must drive higher coolant GPM');
  assert.ok(
    wot.exhaustPortTempF > wot.chamberHotspotTempF &&
      wot.chamberHotspotTempF > wot.thermostatOutletF &&
      wot.thermostatOutletF > wot.radiatorOutletF,
    'Thermal gradient must peak at exhaust ports/chambers and cool down toward thermostat & radiator outlet',
  );
});

test('Airflow velocity & CFM increase with RPM and fuel spray follows firing order 1-8-4-3-6-5-7-2', () => {
  const lowRpm = simulateAirflowAndFuel({ rpm: 1000, crankAngleDeg: 0 });
  const highRpm = simulateAirflowAndFuel({ rpm: 5000, crankAngleDeg: 90 });

  assert.ok(highRpm.airflowCfm > lowRpm.airflowCfm * 4);
  assert.ok(highRpm.intakeVelocityFtSec > lowRpm.intakeVelocityFtSec * 4);
  assert.ok(highRpm.fuelFlowLbHr > lowRpm.fuelFlowLbHr);

  const firingSequenceSeen: number[] = [];
  for (let deg = 0; deg < 720; deg += 90) {
    firingSequenceSeen.push(simulateAirflowAndFuel({ rpm: 2000, crankAngleDeg: deg }).activeFiringCylinder);
  }
  assert.deepEqual(firingSequenceSeen, [...SBC_FIRING_ORDER]);
});

test('Bearing temperatures (main, rod, cam) rise with RPM/load and fall with increased oil flow/cooling', () => {
  const lowLoad = simulateBearingThermalAndOil({ rpm: 1200, loadPct: 20, baseOilPressurePsi: 45 });
  const highLoad = simulateBearingThermalAndOil({ rpm: 5600, loadPct: 90, baseOilPressurePsi: 45 });

  assert.ok(highLoad.rodBearingTempF > lowLoad.rodBearingTempF);
  assert.ok(highLoad.mainBearingTempF > lowLoad.mainBearingTempF);
  assert.ok(highLoad.camBearingTempF > lowLoad.camBearingTempF);
  assert.ok(highLoad.rodBearingTempF > highLoad.camBearingTempF, 'Rod bearing runs hotter than 0.5x cam bearing');

  const lowOilFlow = simulateBearingThermalAndOil({ rpm: 4000, loadPct: 75, baseOilPressurePsi: 25, baseOilTempF: 215 });
  const highOilFlow = simulateBearingThermalAndOil({ rpm: 4000, loadPct: 75, baseOilPressurePsi: 65, baseOilTempF: 185 });
  assert.ok(highOilFlow.oilFlowGpm > lowOilFlow.oilFlowGpm);
  assert.ok(highOilFlow.rodBearingTempF < lowOilFlow.rodBearingTempF);
  assert.ok(highOilFlow.mainBearingTempF < lowOilFlow.mainBearingTempF);
});

test('Coolant, bearing, and airflow simulators react to engine displacement, boost, and cylinders without telemetry drift', () => {
  const sbc350Coolant = simulateCoolantCircuit({
    rpm: 2500,
    loadPct: 70,
    displacementCid: 349.85,
    cylinders: 8,
    boostPsi: 6.5,
    redlineRpm: 6200,
    blockMaterial: 'Iron',
  });
  const sbc350DefaultCoolant = simulateCoolantCircuit({ rpm: 2500, loadPct: 70 });
  assert.deepEqual(sbc350Coolant, sbc350DefaultCoolant);

  const bbc454Coolant = simulateCoolantCircuit({
    rpm: 2500,
    loadPct: 70,
    displacementCid: 454,
    cylinders: 8,
    boostPsi: 0,
    redlineRpm: 6000,
    blockMaterial: 'Iron',
  });
  assert.notEqual(bbc454Coolant.flowGpm, sbc350Coolant.flowGpm);

  const i4Air = simulateAirflowAndFuel({
    rpm: 3000,
    crankAngleDeg: 0,
    displacementCid: 122,
    boostPsi: 14,
    cylinders: 4,
    firingOrder: '1-3-4-2',
    redlineRpm: 7200,
  });
  const v8Air = simulateAirflowAndFuel({
    rpm: 3000,
    crankAngleDeg: 0,
    displacementCid: 349.85,
    boostPsi: 6.5,
    cylinders: 8,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 6200,
  });
  assert.notEqual(i4Air.airflowCfm, v8Air.airflowCfm);
  assert.ok(i4Air.airflowCfm < v8Air.airflowCfm);
});

