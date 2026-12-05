import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateGasketAsciiStl,
  generateGasketDxf,
  generatePartsBomCsv,
  generateMachineSpecSheetJson,
  generateMachineSpecSheetMd,
  generateBracketSvgProfile,
  STEP_EXPORT_CAPABILITY,
} from './exportGenerators';

describe('CAD & Shop Export Generators', () => {
  const sampleSketch = {
    partName: 'SBC Head Gasket',
    partNumber: 'QF-HG-350-A',
    widthIn: 24,
    heightIn: 10,
    filletIn: 0.5,
    holeDiaIn: 0.75,
    thicknessIn: 0.25,
    holeCount: 3,
    volumeIn3: 17.66,
    estWeightLbs: 1.75,
  };

  it('produces valid ASCII STL and R12 DXF geometry', () => {
    const stl = generateGasketAsciiStl(sampleSketch);
    assert.match(stl, /^solid QF-HG-350-A/);
    assert.match(stl, /endsolid QF-HG-350-A$/);

    const dxf = generateGasketDxf(sampleSketch);
    assert.match(dxf, /ENTITIES/);
    assert.match(dxf, /CIRCLE/);
    assert.match(dxf, /EOF$/);
  });

  it('generates clean CSV BOM and Machine Spec Sheet JSON/MD with thread pitch and provenance', () => {
    const rows = [
      {
        partNumber: 'Weiand #7136',
        name: 'Weiand 6-71 Blower Manifold',
        material: '356-T6 Aluminum',
        qty: 1,
        massLbs: 28.4,
        threadPitch: '3/8"-16 UNC',
        torqueFtLb: 30,
        clearanceSpec: '3.6875" height (0.0508" apex delta)',
        provenance: "NEEDING RAY'S MEASUREMENT",
      },
    ];
    const csv = generatePartsBomCsv(rows);
    assert.match(csv, /Item,PartNumber,Name,Material,Qty,UnitMassLbs,ThreadPitch,TorqueFtLb,ClearanceSpec,Provenance/);
    assert.match(csv, /Weiand #7136/);

    const md = generateMachineSpecSheetMd({
      engineName: 'SBC 350 Camless',
      baselineNote: '385 HP / 414 TQ',
      camRule: 'cam = crank x 0.5',
      derivedApexIn: 12.763277,
      weiandDiscrepancyNote: '0.0508 in delta',
      parts: rows,
    });
    assert.match(md, /12\.763277/);
    assert.match(md, /NOT YET WORKING/);

    const json = JSON.parse(
      generateMachineSpecSheetJson({
        engineName: 'SBC 350 Camless',
        baselineNote: '385 HP / 414 TQ',
        camRule: 'cam = crank x 0.5',
        derivedApexIn: 12.763277,
        weiandDiscrepancyNote: '0.0508 in delta',
        parts: rows,
      }),
    );
    assert.equal(json.stepExportStatus, 'NOT YET WORKING');
    assert.equal(STEP_EXPORT_CAPABILITY.nurbsStepStatus, 'NOT YET WORKING');
  });

  it('creates scaled 2D laser SVG profile with dimension callouts and units', () => {
    const svg = generateBracketSvgProfile({
      partName: 'Header Flange',
      partNumber: 'QF-HDR-FLG',
      widthIn: 19.685,
      heightIn: 2.5,
      filletIn: 0.25,
      holeDiaIn: 0.375,
      holeCount: 6,
      thicknessIn: 0.375,
    });
    assert.match(svg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /WIDTH: 19\.685 in/);
    assert.match(svg, /UNITS: INCH/);
    assert.match(svg, /<circle /);
  });
});
