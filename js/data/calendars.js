/*
 * AgroNex AI - per-crop task templates (day offsets from sowing). TYPICAL schedules, not calibrated.
 * AgroNex.data.calendars[cropKey] = [ {key, type, dayOffset|atEnd, repeatEvery?, repeatUntil?, titleKey, notesKey, title{en,hi,mr}, notes{en,hi,mr}} ]
 * '_default' is used for crops without their own template.
 * Task types: fertilizer | irrigation | scouting | spray | harvest.
 * i18n keys are 'cal.task.<key>' and 'cal.task.<key>.notes'; inline title/notes are provided as a fallback.
 * Fertilizer and spray tasks give timing reminders only, never product names or doses.
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};

  function T(en, hi, mr) { return { en: en, hi: hi, mr: mr }; }
  function task(key, type, o, title, notes) {
    var t = { key: key, type: type, titleKey: 'cal.task.' + key, notesKey: 'cal.task.' + key + '.notes', title: title, notes: notes };
    for (var k in o) t[k] = o[k];
    return t;
  }

  var SHARED = {
    basal: task('basal_fert', 'fertilizer', { dayOffset: 0 },
      T('Basal nutrition check', 'बेसल पोषण जाँच', 'पायाभूत अन्नद्रव्य तपासणी'),
      T('Confirm basal nutrients were applied as per your soil test and local guidance.', 'मिट्टी जाँच और स्थानीय सलाह के अनुसार बेसल पोषक तत्व दिए गए हैं, यह सुनिश्चित करें।', 'माती तपासणी व स्थानिक सल्ल्यानुसार पायाभूत अन्नद्रव्ये दिली आहेत याची खात्री करा.')),
    irrigCheck: task('irrigation_check', 'irrigation', { dayOffset: 7, repeatEvery: 7 },
      T('Soil moisture and irrigation check', 'मिट्टी की नमी और सिंचाई जाँच', 'मातीतील ओलावा व सिंचन तपासणी'),
      T('Check soil moisture and use the Irrigation tool for a simulated estimate.', 'मिट्टी की नमी जाँचें और अनुमान के लिए सिंचाई टूल देखें।', 'मातीतील ओलावा तपासा आणि अंदाजासाठी सिंचन साधन पाहा.')),
    scout: task('scouting', 'scouting', { dayOffset: 10, repeatEvery: 10 },
      T('Field scouting', 'खेत का निरीक्षण', 'शेताची पाहणी'),
      T('Walk the field, check leaves for spots, pests or wilting; scan a leaf in the Disease tool if unsure.', 'खेत में घूमें, पत्तियों पर धब्बे, कीट या मुरझाना देखें; संदेह हो तो रोग टूल में पत्ती स्कैन करें।', 'शेतात फिरून पानांवर ठिपके, कीड किंवा मर तपासा; शंका असल्यास रोग साधनात पान स्कॅन करा.')),
    topDress: function (day) {
      return task('top_dress_' + day, 'fertilizer', { dayOffset: day },
        T('Top-dressing timing', 'टॉप-ड्रेसिंग का समय', 'वरखत देण्याची वेळ'),
        T('Time for a top-dressing round if the crop needs it; postpone if heavy rain is forecast. Ask local guidance for amounts.', 'फसल को ज़रूरत हो तो टॉप-ड्रेसिंग का समय; भारी बारिश का पूर्वानुमान हो तो टालें। मात्रा के लिए स्थानीय सलाह लें।', 'पिकाला गरज असल्यास वरखताची वेळ; जोरदार पावसाचा अंदाज असल्यास पुढे ढकला. प्रमाणासाठी स्थानिक सल्ला घ्या.'));
    },
    sprayReview: function (day) {
      return task('spray_review_' + day, 'spray', { dayOffset: day },
        T('Crop protection review', 'फसल सुरक्षा समीक्षा', 'पीक संरक्षण आढावा'),
        T('Spray only if scouting shows a real problem, and avoid windy or rainy hours. Follow local guidance and label instructions.', 'निरीक्षण में वास्तविक समस्या दिखे तभी छिड़काव करें; तेज हवा या बारिश के समय न करें। स्थानीय सलाह और लेबल निर्देश मानें।', 'पाहणीत खरी समस्या दिसली तरच फवारणी करा; वारा किंवा पावसाच्या वेळी टाळा. स्थानिक सल्ला व लेबलच्या सूचना पाळा.'));
    },
    harvestEnd: task('harvest', 'harvest', { atEnd: true },
      T('Harvest window', 'कटाई का समय', 'काढणीचा कालावधी'),
      T('Expected harvest period for this crop (typical duration). Check maturity in the field.', 'इस फसल की अपेक्षित कटाई अवधि (सामान्य अवधि)। खेत में परिपक्वता जाँचें।', 'या पिकाचा अपेक्षित काढणी कालावधी (सामान्य कालावधी). शेतात परिपक्वता तपासा.'))
  };

  root.AgroNex.data.calendars = {
    tomato: [
      SHARED.basal,
      task('transplant_check', 'scouting', { dayOffset: 7 },
        T('Check transplant establishment', 'रोपाई की स्थापना जाँचें', 'रोपांची स्थापना तपासा'),
        T('Replace dead seedlings and make sure plants are upright.', 'मरे पौधे बदलें और सुनिश्चित करें कि पौधे सीधे हैं।', 'मेलेली रोपे बदला आणि रोपे सरळ असल्याची खात्री करा.')),
      task('irrigation_check', 'irrigation', { dayOffset: 5, repeatEvery: 5 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      SHARED.scout,
      SHARED.topDress(25),
      task('staking', 'scouting', { dayOffset: 28 },
        T('Stake and tie plants', 'पौधों को सहारा दें और बाँधें', 'झाडांना आधार द्या व बांधा'),
        T('Support plants with stakes or strings to keep fruit off the soil.', 'फल मिट्टी से दूर रखने के लिए खूँटी या रस्सी से सहारा दें।', 'फळे मातीपासून दूर राहावी म्हणून काठ्या किंवा दोरीने आधार द्या.')),
      SHARED.sprayReview(40),
      SHARED.topDress(55),
      task('harvest_picking', 'harvest', { dayOffset: 85, repeatEvery: 7, repeatUntil: 140 },
        T('Harvest picking', 'फल तुड़ाई', 'फळांची तोडणी'),
        T('Pick ripe fruit regularly; sort out damaged fruit.', 'पके फल नियमित तोड़ें; खराब फल अलग करें।', 'पिकलेली फळे नियमित तोडा; खराब फळे वेगळी करा.'))
    ],
    cotton: [
      SHARED.basal,
      task('gap_filling', 'scouting', { dayOffset: 12 },
        T('Gap filling and thinning', 'खाली जगह भरना और विरलन', 'नांगे भरणे व विरळणी'),
        T('Fill gaps and thin to one healthy plant per hill.', 'खाली जगह भरें और प्रति स्थान एक स्वस्थ पौधा रखें।', 'नांगे भरा आणि प्रत्येक जागी एक निरोगी रोप ठेवा.')),
      task('irrigation_check', 'irrigation', { dayOffset: 10, repeatEvery: 10 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      SHARED.topDress(35),
      task('pest_scouting', 'scouting', { dayOffset: 10, repeatEvery: 7, repeatUntil: 150 },
        T('Pest scouting (bollworm, sucking pests)', 'कीट निरीक्षण (बॉलवर्म, रस चूसक कीट)', 'कीड पाहणी (बोंडअळी, रसशोषक कीड)'),
        T('Check squares, flowers and bolls for damage and look for sucking pests on leaves.', 'कलियों, फूलों और डोडों में नुकसान देखें और पत्तियों पर रस चूसक कीट खोजें।', 'पाते, फुले व बोंडांमध्ये नुकसान तपासा आणि पानांवर रसशोषक कीड पाहा.')),
      SHARED.topDress(65),
      SHARED.sprayReview(75),
      task('cotton_picking', 'harvest', { dayOffset: 150, repeatEvery: 15, repeatUntil: 195 },
        T('Cotton picking round', 'कपास चुनाई', 'कापूस वेचणी'),
        T('Pick fully opened bolls in dry weather; keep clean and graded.', 'पूरी खिले डोडे सूखे मौसम में चुनें; साफ और अलग-अलग ग्रेड में रखें।', 'पूर्ण उमललेली बोंडे कोरड्या हवामानात वेचा; स्वच्छ व प्रतवारी करून ठेवा.'))
    ],
    soybean: [
      SHARED.basal,
      task('weeding', 'scouting', { dayOffset: 20 },
        T('First weeding', 'पहली निराई', 'पहिली निंदणी'),
        T('Remove weeds early; they compete most in the first weeks.', 'खरपतवार जल्दी हटाएँ; शुरुआती हफ्तों में वे सबसे अधिक प्रतिस्पर्धा करते हैं।', 'तण लवकर काढा; सुरुवातीच्या आठवड्यांत ते सर्वाधिक स्पर्धा करतात.')),
      task('scouting', 'scouting', { dayOffset: 14, repeatEvery: 10, repeatUntil: 110 }, SHARED.scout.title, SHARED.scout.notes),
      task('irrigation_check', 'irrigation', { dayOffset: 10, repeatEvery: 10 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      SHARED.sprayReview(45),
      task('pod_fill_water', 'irrigation', { dayOffset: 65 },
        T('Pod-filling moisture check', 'फली भरने के समय नमी जाँच', 'शेंगा भरताना ओलावा तपासणी'),
        T('Water stress during flowering and pod filling reduces yield; check moisture carefully.', 'फूल और फली भरने के समय पानी की कमी उपज घटाती है; नमी ध्यान से जाँचें।', 'फुलोरा व शेंगा भरताना पाण्याचा ताण उत्पादन घटवतो; ओलावा काळजीपूर्वक तपासा.')),
      SHARED.harvestEnd
    ],
    _default: [
      SHARED.basal,
      SHARED.irrigCheck,
      SHARED.scout,
      SHARED.topDress(30),
      SHARED.sprayReview(50),
      SHARED.harvestEnd
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
