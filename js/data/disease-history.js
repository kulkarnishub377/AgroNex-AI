/* AgroNex AI - sample disease-scan history (SAMPLE results, not real predictions). Dates are relative to load time. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  var A = root.AgroNex;
  A.data = A.data || {};

  function iso(daysAgo) { return new Date(Date.now() - daysAgo * 86400000).toISOString(); }
  var MODEL = { name: 'sample-disease-classifier', version: '0.0-mock', isMock: true };
  var DISCLAIMER = 'Sample result, not a real prediction. Confirm with a local agriculture expert before acting.';

  function adviceFor(label) {
    var d = A.data.diseases && A.data.diseases[label];
    return d ? d.advice : { confirmSteps: [], organic: [], chemical: [], prevention: [] };
  }
  function item(label, p) {
    var d = A.data.diseases && A.data.diseases[label];
    return { classLabel: label, cropKey: d ? d.cropKey : null, diseaseKey: d ? d.diseaseKey : null, isHealthy: d ? d.isHealthy : false, probability: p };
  }

  A.data.diseaseHistory = [
    {
      id: 'dh_1', userId: 'user_farmer1', farmId: 'farm_nashik', createdAt: iso(3), cropHint: 'tomato', imageThumb: null,
      model: MODEL,
      topK: [item('Tomato___Late_blight', 0.74), item('Tomato___Early_blight', 0.16), item('Tomato___Target_Spot', 0.05)],
      uncertainty: { level: 'low', margin: 0.58, note: 'Top result is well ahead of the others (sample).' },
      explanation: ['Sample explanation: leaf pattern resembles late blight in the training examples.'],
      advice: adviceFor('Tomato___Late_blight'), disclaimer: DISCLAIMER
    },
    {
      id: 'dh_2', userId: 'user_farmer1', farmId: 'farm_nashik', createdAt: iso(9), cropHint: 'tomato', imageThumb: null,
      model: MODEL,
      topK: [item('Tomato___Septoria_leaf_spot', 0.48), item('Tomato___Bacterial_spot', 0.31), item('Tomato___Early_blight', 0.12)],
      uncertainty: { level: 'high', margin: 0.17, note: 'Top two results are close; treat as uncertain (sample).' },
      explanation: ['Sample explanation: small spots could match more than one class.'],
      advice: adviceFor('Tomato___Septoria_leaf_spot'), disclaimer: DISCLAIMER
    },
    {
      id: 'dh_3', userId: 'user_farmer1', farmId: 'farm_latur', createdAt: iso(15), cropHint: 'soybean', imageThumb: null,
      model: MODEL,
      topK: [item('Soybean___healthy', 0.79), item('Tomato___healthy', 0.07), item('Potato___healthy', 0.04)],
      uncertainty: { level: 'low', margin: 0.72, note: 'Top result is well ahead of the others (sample).' },
      explanation: ['Sample explanation: leaf looks evenly green with no lesions.'],
      advice: adviceFor('Soybean___healthy'), disclaimer: DISCLAIMER
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
