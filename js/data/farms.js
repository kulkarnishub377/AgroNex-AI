/* AgroNex AI - demo farms (Maharashtra). Sowing dates are relative to today, computed at load. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};

  function dayStr(offset) {
    var d = new Date();
    d.setDate(d.getDate() + offset);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  root.AgroNex.data.farms = [
    {
      id: 'farm_nashik', ownerId: 'user_farmer1', name: 'Patil Tomato Plot',
      village: 'Pimpalgaon Baswant', district: 'Nashik', lat: 20.17, lon: 73.99,
      areaAcres: 2.5, soilType: 'black', irrigationMethod: 'drip', waterSource: 'Well',
      soilTest: { N: 95, P: 42, K: 60, ph: 7.2, testedOn: dayStr(-200) },
      crops: [
        { id: 'crop_nashik_tomato', farmId: 'farm_nashik', cropKey: 'tomato', variety: 'Hybrid (sample)', areaAcres: 2.5,
          sowingDate: dayStr(-35), status: 'growing', lastIrrigationDate: dayStr(-2), soilMoisturePct: 28 }
      ]
    },
    {
      id: 'farm_yavatmal', ownerId: 'user_farmer1', name: 'Ner Cotton Field',
      village: 'Ner', district: 'Yavatmal', lat: 20.47, lon: 78.34,
      areaAcres: 5, soilType: 'black', irrigationMethod: 'sprinkler', waterSource: 'Farm pond',
      crops: [
        { id: 'crop_yavatmal_cotton', farmId: 'farm_yavatmal', cropKey: 'cotton', variety: 'Bt hybrid (sample)', areaAcres: 5,
          sowingDate: dayStr(-70), status: 'growing', lastIrrigationDate: dayStr(-6) }
      ]
    },
    {
      id: 'farm_latur', ownerId: 'user_farmer1', name: 'Latur Soybean Block',
      village: 'Ausa', district: 'Latur', lat: 18.25, lon: 76.5,
      areaAcres: 3, soilType: 'clay_loam', irrigationMethod: 'flood', waterSource: 'Canal',
      soilTest: { N: 60, P: 30, K: 110, ph: 6.9, testedOn: dayStr(-900) },
      crops: [
        { id: 'crop_latur_soybean', farmId: 'farm_latur', cropKey: 'soybean', variety: 'JS-335 (sample)', areaAcres: 3,
          sowingDate: dayStr(-45), status: 'growing', soilMoisturePct: 24 }
      ]
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
