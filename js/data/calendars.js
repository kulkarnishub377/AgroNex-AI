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
    wheat: [
      SHARED.basal,
      task('crown_root_water', 'irrigation', { dayOffset: 21 },
        T('Crown root irrigation', 'ताज जड़ अवस्था की सिंचाई', 'मुकुटमुळे अवस्थेतील पाणी'),
        T('This is the most important watering for wheat. Do not miss it if the soil is dry.', 'गेहूँ के लिए यह सबसे ज़रूरी पानी है। मिट्टी सूखी हो तो न चूकें।', 'गव्हासाठी हे सर्वात महत्त्वाचे पाणी आहे. माती कोरडी असल्यास चुकवू नका.')),
      task('irrigation_check', 'irrigation', { dayOffset: 14, repeatEvery: 14 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      SHARED.topDress(22),
      task('weed_check', 'scouting', { dayOffset: 30 },
        T('Weed check', 'खरपतवार जाँच', 'तण तपासणी'),
        T('Remove weeds early, before they compete with the crop.', 'फसल से होड़ लगने से पहले खरपतवार निकालें।', 'पिकाशी स्पर्धा होण्यापूर्वी तण काढा.')),
      SHARED.scout,
      SHARED.sprayReview(60),
      task('flowering_water', 'scouting', { dayOffset: 75 },
        T('Protect flowering and grain filling', 'फूल और दाना भरने की अवस्था बचाएँ', 'फुलोरा व दाणे भरण्याची अवस्था सांभाळा'),
        T('Avoid water stress now; irrigate on calm days so the crop does not fall.', 'अभी पानी की कमी न होने दें; फसल न गिरे इसलिए शांत दिन में सिंचाई करें।', 'आता पाण्याचा ताण पडू देऊ नका; पीक लोळू नये म्हणून वारा नसताना पाणी द्या.')),
      SHARED.harvestEnd
    ],
    rice: [
      SHARED.basal,
      task('transplant_check', 'scouting', { dayOffset: 7 },
        T('Check transplant establishment', 'रोपाई की स्थापना जाँचें', 'रोपांची स्थापना तपासा'),
        T('Fill gaps and keep shallow water while seedlings settle.', 'खाली जगह भरें और पौधे जमने तक उथला पानी रखें।', 'नांगे भरा आणि रोपे रुजेपर्यंत उथळ पाणी ठेवा.')),
      task('irrigation_check', 'irrigation', { dayOffset: 7, repeatEvery: 7 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      SHARED.scout,
      task('weed_check', 'scouting', { dayOffset: 20 },
        T('Weed check', 'खरपतवार जाँच', 'तण तपासणी'),
        T('Weed in the first weeks, when it matters most.', 'शुरुआती हफ्तों में निराई सबसे ज़रूरी है।', 'सुरुवातीच्या आठवड्यांत निंदणी सर्वात महत्त्वाची.')),
      SHARED.topDress(25),
      SHARED.topDress(55),
      SHARED.sprayReview(60),
      task('drain_before_harvest', 'scouting', { dayOffset: 135 },
        T('Drain the field before harvest', 'कटाई से पहले पानी निकालें', 'कापणीपूर्वी पाणी काढा'),
        T('Let the field dry so grain ripens evenly and harvest is easier.', 'खेत सूखने दें ताकि दाना समान पके और कटाई आसान हो।', 'शेत वाळू द्या म्हणजे दाणे एकसारखे पिकतील व कापणी सोपी होईल.')),
      SHARED.harvestEnd
    ],
    maize: [
      SHARED.basal,
      task('thinning', 'scouting', { dayOffset: 15 },
        T('Thinning and gap filling', 'विरलन और खाली जगह भरना', 'विरळणी व नांगे भरणे'),
        T('Keep one healthy plant at each spot.', 'हर जगह एक स्वस्थ पौधा रखें।', 'प्रत्येक जागी एक निरोगी रोप ठेवा.')),
      task('irrigation_check', 'irrigation', { dayOffset: 8, repeatEvery: 8 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      SHARED.scout,
      task('armyworm_check', 'scouting', { dayOffset: 14, repeatEvery: 7, repeatUntil: 60 },
        T('Look for fall armyworm', 'फ़ॉल आर्मीवर्म देखें', 'लष्करी अळी तपासा'),
        T('Check the leaf whorl for holes, droppings and caterpillars.', 'पत्तियों की पोंगली में छेद, मल और इल्ली देखें।', 'पोंग्यात छिद्रे, विष्ठा व अळी पाहा.')),
      SHARED.topDress(25),
      SHARED.topDress(45),
      task('tasseling_water', 'scouting', { dayOffset: 55 },
        T('Protect tasseling and silking', 'नर-मादा फूल अवस्था बचाएँ', 'तुरा व रेशीम अवस्था सांभाळा'),
        T('Water stress now reduces grain set the most.', 'इस समय पानी की कमी से दाने सबसे ज़्यादा घटते हैं।', 'या वेळी पाण्याच्या ताणाने दाणे सर्वाधिक घटतात.')),
      SHARED.harvestEnd
    ],
    potato: [
      SHARED.basal,
      task('emergence_check', 'scouting', { dayOffset: 15 },
        T('Check emergence', 'अंकुरण जाँचें', 'उगवण तपासा'),
        T('Look for gaps and rotting seed pieces; do not over-water.', 'खाली जगह और सड़े बीज कंद देखें; ज़्यादा पानी न दें।', 'नांगे व कुजलेले बेणे पाहा; जास्त पाणी देऊ नका.')),
      task('irrigation_check', 'irrigation', { dayOffset: 7, repeatEvery: 7 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      SHARED.scout,
      task('earthing_up', 'scouting', { dayOffset: 30 },
        T('Earthing up', 'मिट्टी चढ़ाना', 'माती चढवणे'),
        T('Cover tubers with soil so they do not turn green.', 'कंद हरे न हों इसलिए उन पर मिट्टी चढ़ाएँ।', 'बटाटे हिरवे पडू नयेत म्हणून त्यावर माती चढवा.')),
      SHARED.topDress(30),
      task('late_blight_watch', 'scouting', { dayOffset: 35, repeatEvery: 7, repeatUntil: 90 },
        T('Watch for late blight', 'पछेती झुलसा पर नज़र', 'उशिरा येणाऱ्या करप्यावर लक्ष'),
        T('After cool damp days check leaves for dark water-soaked patches.', 'ठंडे नम दिनों के बाद पत्तियों पर गहरे गीले धब्बे देखें।', 'थंड दमट दिवसांनंतर पानांवर गडद पाणथळ डाग पाहा.')),
      task('stop_water', 'scouting', { dayOffset: 115 },
        T('Stop irrigation before digging', 'खुदाई से पहले सिंचाई बंद करें', 'काढणीपूर्वी पाणी बंद करा'),
        T('Let skins set so tubers store better.', 'छिलका पक्का होने दें ताकि कंद अच्छे टिकें।', 'साल घट्ट होऊ द्या म्हणजे साठवण चांगली होते.')),
      SHARED.harvestEnd
    ],
    sugarcane: [
      SHARED.basal,
      task('gap_filling', 'scouting', { dayOffset: 30 },
        T('Germination check and gap filling', 'अंकुरण जाँच और खाली जगह भरना', 'उगवण तपासणी व नांगे भरणे'),
        T('Fill gaps early for an even crop.', 'एक समान फसल के लिए खाली जगह जल्दी भरें।', 'एकसारख्या पिकासाठी नांगे लवकर भरा.')),
      task('irrigation_check', 'irrigation', { dayOffset: 12, repeatEvery: 12 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      task('scouting', 'scouting', { dayOffset: 20, repeatEvery: 20 },
        T('Field scouting', 'खेत का निरीक्षण', 'शेताची पाहणी'),
        T('Check for borers, dead hearts and leaf disease.', 'तना छेदक, सूखी गोभ और पत्ती रोग देखें।', 'खोड कीड, मरलेले पोंगे व पानांवरील रोग पाहा.')),
      SHARED.topDress(45),
      SHARED.topDress(90),
      task('earthing_up', 'scouting', { dayOffset: 120 },
        T('Earthing up', 'मिट्टी चढ़ाना', 'बाळ बांधणी / मोठी बांधणी'),
        T('Support the cane with soil before it grows tall.', 'गन्ना लंबा होने से पहले मिट्टी चढ़ाकर सहारा दें।', 'ऊस उंच होण्यापूर्वी माती लावून आधार द्या.')),
      task('propping', 'scouting', { dayOffset: 240 },
        T('Tie and prop canes', 'गन्ने को बाँधकर सहारा दें', 'ऊस बांधून आधार द्या'),
        T('Tie rows to stop lodging in wind and rain.', 'हवा-बारिश में गिरने से बचाने के लिए कतारें बाँधें।', 'वारा-पावसात लोळू नये म्हणून ओळी बांधा.')),
      SHARED.harvestEnd
    ],
    chickpea: [
      SHARED.basal,
      task('emergence_check', 'scouting', { dayOffset: 10 },
        T('Check emergence', 'अंकुरण जाँचें', 'उगवण तपासा'),
        T('Fill gaps and remove wilted seedlings.', 'खाली जगह भरें और मुरझाए पौधे हटाएँ।', 'नांगे भरा व मरलेली रोपे काढा.')),
      task('irrigation_check', 'irrigation', { dayOffset: 20, repeatEvery: 20 },
        T('Soil moisture and irrigation check', 'मिट्टी की नमी और सिंचाई जाँच', 'मातीतील ओलावा व सिंचन तपासणी'),
        T('Gram needs little water; too much causes wilt. Water lightly only if the soil is dry.', 'चने को कम पानी चाहिए; ज़्यादा से उकठा होता है। मिट्टी सूखी हो तभी हल्का पानी दें।', 'हरभऱ्याला कमी पाणी लागते; जास्त पाण्याने मर येते. माती कोरडी असल्यासच हलके पाणी द्या.')),
      task('nipping', 'scouting', { dayOffset: 35 },
        T('Nip the shoot tips', 'खुटाई करें', 'शेंडे खुडा'),
        T('Light nipping encourages branching, if it suits your variety.', 'किस्म के अनुकूल हो तो हल्की खुटाई से शाखाएँ बढ़ती हैं।', 'वाणाला योग्य असल्यास हलकी खुडणी केल्याने फांद्या वाढतात.')),
      SHARED.scout,
      task('pod_borer_watch', 'scouting', { dayOffset: 40, repeatEvery: 7, repeatUntil: 90 },
        T('Watch for pod borer', 'फली छेदक पर नज़र', 'घाटे अळीवर लक्ष'),
        T('Check flowers and pods for larvae; pheromone traps help.', 'फूल और फलियों में इल्ली देखें; फेरोमोन ट्रैप मदद करते हैं।', 'फुले व घाट्यांत अळी पाहा; कामगंध सापळे उपयोगी.')),
      SHARED.harvestEnd
    ],
    pigeonpeas: [
      SHARED.basal,
      task('thinning', 'scouting', { dayOffset: 20 },
        T('Thinning and gap filling', 'विरलन और खाली जगह भरना', 'विरळणी व नांगे भरणे'),
        T('Keep the recommended spacing with healthy plants.', 'स्वस्थ पौधों के साथ सही दूरी रखें।', 'निरोगी रोपांसह योग्य अंतर ठेवा.')),
      task('irrigation_check', 'irrigation', { dayOffset: 20, repeatEvery: 20 }, SHARED.irrigCheck.title, SHARED.irrigCheck.notes),
      task('weed_check', 'scouting', { dayOffset: 30 },
        T('Weed check', 'खरपतवार जाँच', 'तण तपासणी'),
        T('Keep the field clean in the first two months.', 'पहले दो महीने खेत साफ रखें।', 'पहिले दोन महिने शेत स्वच्छ ठेवा.')),
      task('scouting', 'scouting', { dayOffset: 15, repeatEvery: 15 },
        T('Field scouting', 'खेत का निरीक्षण', 'शेताची पाहणी'),
        T('Look for wilt, sterility mosaic and leaf-eating insects.', 'उकठा, बाँझ रोग और पत्ती खाने वाले कीट देखें।', 'मर, वांझ रोग व पाने खाणारी कीड पाहा.')),
      task('pod_borer_watch', 'scouting', { dayOffset: 90, repeatEvery: 7, repeatUntil: 160 },
        T('Watch for pod borer', 'फली छेदक पर नज़र', 'शेंगा पोखरणाऱ्या अळीवर लक्ष'),
        T('At flowering and podding check for larvae and damaged pods.', 'फूल और फली के समय इल्ली और खराब फलियाँ देखें।', 'फुलोरा व शेंगा लागताना अळी व खराब शेंगा पाहा.')),
      SHARED.harvestEnd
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
