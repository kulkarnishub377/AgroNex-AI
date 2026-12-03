/* AgroNex AI - sample admin statistics (AdminStats shape). All numbers are made up for the prototype (sampleOnly:true). */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};

  var counts = [12, 18, 15, 22, 27, 21, 30, 25, 19, 33, 29, 24, 36, 31];
  var predictionsByDay = counts.map(function (c, i) {
    var d = new Date();
    d.setDate(d.getDate() - (counts.length - 1 - i));
    return { date: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2), count: c };
  });

  root.AgroNex.data.adminStats = {
    users: 248,
    farms: 391,
    predictionsByDay: predictionsByDay,
    topDiseases: [
      { classLabel: 'Tomato___Late_blight', count: 64 },
      { classLabel: 'Tomato___Early_blight', count: 47 },
      { classLabel: 'Potato___Late_blight', count: 33 },
      { classLabel: 'Corn_(maize)___Common_rust_', count: 26 },
      { classLabel: 'Tomato___Bacterial_spot', count: 19 }
    ],
    cropsByArea: [
      { cropKey: 'cotton', acres: 820 },
      { cropKey: 'soybean', acres: 610 },
      { cropKey: 'tomato', acres: 240 },
      { cropKey: 'sugarcane', acres: 190 },
      { cropKey: 'wheat', acres: 150 }
    ],
    languages: { en: 41, hi: 72, mr: 135 },
    sampleOnly: true
  };
})(typeof window !== 'undefined' ? window : globalThis);
