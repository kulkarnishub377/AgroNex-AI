/* AgroNex AI v4 - trilingual dictionary additions (en / hi / mr).
   Built from a single [en, hi, mr] table so all three languages always have identical keys. */
(function (g) {
  'use strict';
  var K = {
    // ---- updated disease copy (matches 5 MB JPG/PNG/WebP validation) ----
    'disease.dropHint': [
      'Tap to choose a photo or drop it here (JPG, PNG or WebP, up to 5 MB)',
      'फ़ोटो चुनने के लिए टैप करें या यहाँ छोड़ें (JPG, PNG या WebP, अधिकतम 5 MB)',
      'फोटो निवडण्यासाठी टॅप करा किंवा येथे टाका (JPG, PNG किंवा WebP, कमाल 5 MB)'
    ],
    'disease.imageType': [
      'Please choose a JPG, PNG or WebP image.',
      'कृपया JPG, PNG या WebP चित्र चुनें।',
      'कृपया JPG, PNG किंवा WebP प्रतिमा निवडा.'
    ],

    // ---- shell / navigation / mode ----
    'v4.bn.home': ['Home', 'होम', 'होम'],
    'v4.bn.scan': ['Scan', 'स्कैन', 'स्कॅन'],
    'v4.bn.water': ['Water', 'पानी', 'पाणी'],
    'v4.bn.advisor': ['Advisor', 'सलाह', 'सल्ला'],
    'v4.bn.more': ['More', 'और', 'अधिक'],
    'v4.quickNav': ['Quick navigation', 'त्वरित नेविगेशन', 'झटपट नेव्हिगेशन'],
    'v4.liveServer': ['Server live', 'सर्वर चालू', 'सर्व्हर सुरू'],
    'v4.simulationMode': ['Offline simulation', 'ऑफ़लाइन सिमुलेशन', 'ऑफलाइन सिम्युलेशन'],
    'v4.demoModeTap': ['Offline simulation mode active. Tap to re-check backend server.', 'ऑफ़लाइन सिमुलेशन मोड सक्रिय है। बैकएंड जाँचने के लिए टैप करें।', 'ऑफलाइन सिम्युलेशन मोड सुरू आहे. बॅकएंड तपासण्यासाठी टॅप करा.'],
    'v4.checkingServer': ['Checking backend server…', 'बैकएंड सर्वर जाँचा जा रहा है…', 'बॅकएंड सर्व्हर तपासला जात आहे…'],
    'v4.demoActiveToast': ['Backend unreachable – continuing smoothly in offline simulation mode.', 'बैकएंड उपलब्ध नहीं – ऑफ़लाइन सिमुलेशन मोड में जारी है।', 'बॅकएंड उपलब्ध नाही – ऑफलाइन सिम्युलेशन मोडमध्ये सुरू आहे.'],
    'v4.showPassword': ['Show password', 'पासवर्ड दिखाएँ', 'पासवर्ड दाखवा'],
    'v4.hidePassword': ['Hide password', 'पासवर्ड छिपाएँ', 'पासवर्ड लपवा'],
    'v4.chartFallback': ['Chart library unavailable offline – showing data table instead.', 'चार्ट लाइब्रेरी ऑफ़लाइन उपलब्ध नहीं है – डेटा तालिका दिखाई जा रही है।', 'चार्ट लायब्ररी ऑफलाइन उपलब्ध नाही – डेटा तक्ता दाखवत आहे.'],
    'v4.offlineWeatherTitle': ['Offline weather simulation.', 'ऑफ़लाइन मौसम सिमुलेशन।', 'ऑफलाइन हवामान सिम्युलेशन.'],
    'v4.backendFallbackTitle': ['Switched to local simulation.', 'स्थानीय सिमुलेशन चालू हुआ।', 'स्थानिक सिम्युलेशन सुरू झाले.'],
    'v4.backendFallbackDetail': ['The backend could not be reached for this tool, so the in-browser engine ran instead.', 'इस टूल के लिए बैकएंड नहीं मिला, इसलिए ब्राउज़र इंजन चलाया गया।', 'या साधनासाठी बॅकएंड मिळाला नाही, म्हणून ब्राउझर इंजिन चालवले.'],

    // ---- weather scenarios (offline simulation testing) ----
    'v4.wx.simLabel': ['Weather scenario', 'मौसम परिदृश्य', 'हवामान परिस्थिती'],
    'v4.wx.sc.auto': ['Live / Auto', 'लाइव / ऑटो', 'थेट / ऑटो'],
    'v4.wx.sc.normal': ['Normal week', 'सामान्य सप्ताह', 'सामान्य आठवडा'],
    'v4.wx.sc.heatwave': ['Heatwave (40°C)', 'लू (40°C)', 'उष्णतेची लाट (40°C)'],
    'v4.wx.sc.rain': ['Heavy rain', 'भारी बारिश', 'जोरदार पाऊस'],
    'v4.wx.sc.drought': ['Dry spell', 'सूखा दौर', 'कोरडा काळ'],
    'v4.wx.simHint': ['Switch scenarios to see how Weather, Irrigation and Smart Advisor respond offline.', 'ऑफ़लाइन मौसम, सिंचाई और स्मार्ट सलाहकार कैसे बदलते हैं, देखने के लिए परिदृश्य बदलें।', 'ऑफलाइन हवामान, सिंचन व स्मार्ट सल्लागार कसे बदलतात हे पाहण्यासाठी परिस्थिती बदला.'],
    'v4.wx.simActive': ['Simulated scenario active: {name}. Results use sample forecast numbers.', 'सिमुलेटेड परिदृश्य सक्रिय: {name}। परिणाम नमूना पूर्वानुमान का उपयोग करते हैं।', 'सिम्युलेटेड परिस्थिती सुरू: {name}. निकाल नमुना अंदाजावर आधारित आहेत.'],
    'v4.wx.sprayGood': ['Good spray window today (low rain & calm wind).', 'आज छिड़काव के लिए अनुकूल समय (कम बारिश और शांत हवा)।', 'आज फवारणीसाठी योग्य वेळ (कमी पाऊस व शांत वारा).'],
    'v4.wx.sprayHold': ['Hold off on spraying today (rain or wind risk).', 'आज छिड़काव टालें (बारिश या तेज़ हवा का जोखिम)।', 'आज फवारणी टाळा (पाऊस किंवा वाऱ्याची शक्यता).'],
    'v4.wx.heatAlert': ['High heat ahead (peak {tmax}°C). Monitor flowering crops.', 'आगे तेज़ गर्मी (अधिकतम {tmax}°C)। फूल वाली फसलों पर नज़र रखें।', 'पुढे तीव्र उष्णता (कमाल {tmax}°C). फुलोऱ्यातील पिकांवर लक्ष ठेवा.'],

    // ---- disease simulator ----
    'v4.dz.simSamples': ['Try a sample leaf (instant offline demo)', 'नमूना पत्ती आज़माएँ (तुरंत ऑफ़लाइन डेमो)', 'नमुना पान वापरून पहा (त्वरित ऑफलाइन डेमो)'],
    'v4.dz.simHint': ['No photo handy? Pick a simulated leaf to test detection, uncertainty and history comparison.', 'फ़ोटो नहीं है? पहचान, अनिश्चितता और इतिहास तुलना जाँचने के लिए नमूना पत्ती चुनें।', 'फोटो नसेल तर ओळख, अनिश्चितता व इतिहास तुलना पाहण्यासाठी नमुना पान निवडा.'],
    'v4.dz.clearPhoto': ['Clear', 'हटाएँ', 'काढा'],

    // ---- crop rec enhancements ----
    'v4.cr.weatherFilled': ['Filled temperature, humidity and 7-day rain estimate from your farm forecast.', 'आपके खेत के पूर्वानुमान से तापमान, आर्द्रता और 7-दिन की बारिश का अनुमान भरा गया।', 'तुमच्या शेताच्या अंदाजावरून तापमान, आर्द्रता व 7-दिवसांचा पाऊस भरला.'],
    'v4.cr.presetTitle': ['Quick presets', 'त्वरित उदाहरण', 'झटपट उदाहरणे'],
    'v4.cr.presetRice': ['Humid / Rice', 'आर्द्र / धान', 'दमट / भात'],
    'v4.cr.presetCotton': ['Black soil / Cotton', 'काली मिट्टी / कपास', 'काळी माती / कापूस'],
    'v4.cr.presetWheat': ['Cool / Wheat', 'ठंडा / गेहूं', 'थंड / गहू'],
    'v4.cr.remoteAllRequired': ['Connected backend requires all 7 fields (N, P, K, pH, temp, humidity, rainfall). Fill the soil values or run the in-browser simulation.', 'जुड़े हुए बैकएंड के लिए सभी 7 मान आवश्यक हैं। मिट्टी के मान भरें या ब्राउज़र सिमुलेशन चलाएँ।', 'जोडलेल्या बॅकएंडला सर्व 7 मूल्ये लागतात. मातीची मूल्ये भरा किंवा ब्राउझर सिम्युलेशन चालवा.'],
    'v4.cr.runLocalSim': ['Run offline simulation instead', 'इसके बजाय ऑफ़लाइन सिमुलेशन चलाएँ', 'त्याऐवजी ऑफलाइन सिम्युलेशन चालवा'],

    // ---- irrigation simulator ----
    'v4.irr.simControls': ['Live simulation sliders', 'लाइव सिमुलेशन स्लाइडर', 'थेट सिम्युलेशन स्लायडर'],
    'v4.irr.usingDefaultLoc': ['No farm selected – using default location (Shrirampur, Ahilyanagar).', 'कोई खेत चुना नहीं – डिफ़ॉल्ट स्थान (श्रीरामपुर, अहिल्यानगर) उपयोग हो रहा है।', 'शेत निवडलेले नाही – मूळ स्थान (श्रीरामपूर, अहिल्यानगर) वापरले आहे.'],
    'v4.irr.moistureLabel': ['Starting soil moisture', 'शुरुआती मिट्टी नमी', 'सुरुवातीचा मातीतील ओलावा'],
    'v4.irr.autoCalc': ['Adjusting sliders updates the simulated plan automatically.', 'स्लाइडर बदलने से सिमुलेटेड योजना अपने-आप अपडेट होती है।', 'स्लायडर बदलताच सिम्युलेटेड योजना आपोआप बदलते.'],
    'v4.irr.waterSavedMm': ['Difference vs fixed', 'निश्चित से अंतर', 'ठरावीकशी फरक'],
    'v4.irr.tankTitle': ['Root-zone balance', 'जड़ क्षेत्र जल संतुलन', 'मुळांच्या भागातील पाणी'],
    'v4.irr.availablePct': ['{pct}% water left', '{pct}% पानी शेष', '{pct}% पाणी शिल्लक'],

    // ---- calendar ----
    'v4.cal.filterAll': ['All', 'सभी', 'सर्व'],
    'v4.cal.progress': ['Season tasks completed', 'पूर्ण किए गए कार्य', 'पूर्ण झालेली कामे'],
    'v4.cal.taskSaved': ['Task status updated', 'कार्य स्थिति अपडेट हुई', 'कामाची स्थिती अद्ययावत झाली'],
    'v4.cal.today': ['Today', 'आज', 'आज'],

    // ---- dashboard & health ----
    'v4.dash.pendingTasks': ['Pending tasks', 'बाकी कार्य', 'बाकी कामे'],
    'v4.dash.quickDone': ['Done', 'पूर्ण', 'पूर्ण'],
    'v4.dash.simHint': ['Interactive simulation ready', 'इंटरैक्टिव सिमुलेशन तैयार', 'इंटरॅक्टिव्ह सिम्युलेशन तयार'],
    'v4.dash.openAdvisor': ['Open Smart Advisor', 'स्मार्ट सलाहकार खोलें', 'स्मार्ट सल्लागार उघडा'],
    'v4.health.logWater': ['Log irrigation today', 'आज की सिंचाई दर्ज करें', 'आजचे सिंचन नोंदवा'],
    'v4.health.waterLogged': ['Last irrigation updated to today.', 'पिछली सिंचाई आज की तारीख में अपडेट हुई।', 'मागील सिंचन आजच्या तारखेला नोंदवले.'],
    'v4.health.scansCount': ['Leaf scans', 'पत्ती स्कैन', 'पान स्कॅन'],
    'v4.health.tasksCount': ['Tasks done', 'पूर्ण कार्य', 'पूर्ण कामे'],

    // ---- notifications & knowledge ----
    'v4.notif.all': ['All', 'सभी', 'सर्व'],
    'v4.notif.unread': ['Unread', 'अपठित', 'न वाचलेले'],
    'v4.notif.noneUnread': ['No unread notifications.', 'कोई अपठित सूचना नहीं है।', 'कोणतीही न वाचलेली सूचना नाही.'],
    'v4.kb.readMore': ['Read guide', 'गाइड पढ़ें', 'मार्गदर्शक वाचा'],

    // ---- landing v4 interactive simulator ----
    'v4.lp.kicker': ['Offline-ready · English / हिन्दी / मराठी', 'ऑफ़लाइन तैयार · English / हिन्दी / मराठी', 'ऑफलाइन तयार · English / हिन्दी / मराठी'],
    'v4.lp.navModes': ['Modes', 'मोड', 'मोड'],
    'v4.lp.simTitle': ['Field Workbench', 'फ़ील्ड वर्कबेंच', 'फील्ड वर्कबेंच'],
    'v4.lp.tabLeaf': ['Leaf scan', 'पत्ती स्कैन', 'पान स्कॅन'],
    'v4.lp.tabWater': ['Water sim', 'सिंचाई सिम', 'पाणी सिम'],
    'v4.lp.tabCrop': ['Crop fit', 'फसल मिलान', 'पीक जुळणी'],
    'v4.lp.tryLeaf': ['Sample: Tomato Late Blight', 'नमूना: टमाटर पछेती झुलसा', 'नमुना: टोमॅटो उशिरा करपा'],
    'v4.lp.leafEarly': ['Early blight', 'अगेती झुलसा', 'लवकर करपा'],
    'v4.lp.leafHealthy': ['Healthy', 'स्वस्थ', 'निरोगी'],
    'v4.lp.leafNote': ['Possible match only – confirm with KVK before acting.', 'केवल संभावित मिलान – कार्रवाई से पहले KVK से पुष्टि करें।', 'फक्त संभाव्य जुळणी – कृतीपूर्वी KVK कडून खात्री करा.'],
    'v4.lp.simMoisture': ['Soil moisture (%)', 'मिट्टी नमी (%)', 'मातीतील ओलावा (%)'],
    'v4.lp.simRain': ['Forecast rain (mm)', 'अनुमानित बारिश (मिमी)', 'अपेक्षित पाऊस (मिमी)'],
    'v4.lp.simCrop': ['Rainfall (mm)', 'वर्षा (मिमी)', 'पाऊस (मिमी)'],
    'v4.lp.simTemp': ['Temperature (°C)', 'तापमान (°C)', 'तापमान (°C)'],
    'v4.lp.openFull': ['Open full tool in demo', 'डेमो में पूरा टूल खोलें', 'डेमोमध्ये पूर्ण साधन उघडा'],
    'v4.lp.simLabel': ['Simulated', 'सिमुलेटेड', 'सिम्युलेटेड'],
    'v4.lp.badgeServer': ['FastAPI + ML models', 'FastAPI + ML मॉडल', 'FastAPI + ML मॉडेल'],
    'v4.lp.badgeDemo': ['No install · localStorage', 'बिना इंस्टॉल · ब्राउज़र में', 'इंस्टॉल नाही · ब्राउझरमध्ये'],
    'v4.lp.stat1': ['plant disease classes recognised', 'पत्ती रोग श्रेणियाँ', 'पान रोग प्रकार'],
    'v4.lp.stat2': ['crop profiles ranked by NPK & climate', 'फसल प्रोफ़ाइलें', 'पीक प्रोफाइल्स'],
    'v4.lp.stat3': ['weather & water balance forecast', 'मौसम और जल संतुलन पूर्वानुमान', 'हवामान व पाणी ताळेबंद अंदाज'],
    'v4.lp.stat4': ['languages: English, हिन्दी, मराठी', 'भाषाएँ: English, हिन्दी, मराठी', 'भाषा: English, हिन्दी, मराठी'],
    'v4.lp.demoF1': ['Works offline by opening index.html directly', 'index.html खोलकर ऑफ़लाइन चलता है', 'index.html उघडून ऑफलाइन चालते'],
    'v4.lp.demoF2': ['Interactive weather, irrigation & leaf simulations', 'मौसम, सिंचाई और पत्ती सिमुलेशन', 'हवामान, सिंचन व पान सिम्युलेशन'],
    'v4.lp.demoF3': ['Demo farms, chat & history saved in browser', 'डेमो खेत, चैट और इतिहास ब्राउज़र में सुरक्षित', 'डेमो शेते, चॅट व इतिहास ब्राउझरमध्ये जतन'],
    'v4.lp.srvF1': ['FastAPI backend with SQLite & JWT login', 'SQLite और JWT लॉगिन के साथ FastAPI बैकएंड', 'SQLite व JWT लॉगिनसह FastAPI बॅकएंड'],
    'v4.lp.srvF2': ['MobileNetV2 disease & Random Forest crop models', 'MobileNetV2 रोग और Random Forest फसल मॉडल', 'MobileNetV2 रोग व Random Forest पीक मॉडेल'],
    'v4.lp.srvF3': ['Auto-falls back to simulation if offline', 'ऑफ़लाइन होने पर स्वतः सिमुलेशन में बदलता है', 'ऑफलाइन असताना आपोआप सिम्युलेशनवर येते'],
    'v4.lp.extraToolsTitle': ['Also included in the workspace', 'कार्यस्थल में यह भी शामिल है', 'कार्यक्षेत्रात हेही समाविष्ट आहे'],
    'v4.lp.extraToolsSub': ['Preview modules run smoothly offline with local state and sample records.', 'प्रीव्यू मॉड्यूल स्थानीय डेटा के साथ ऑफ़लाइन सुचारू रूप से चलते हैं।', 'प्रीव्ह्यू मॉड्यूल स्थानिक डेटासह ऑफलाइन सुरळीत चालतात.'],

    // ---- farm detail ----
    'v4.farms.totalAcres': ['Total farm area', 'कुल खेत क्षेत्र', 'एकूण शेत क्षेत्र'],
    'v4.farms.totalCrops': ['Active plantings', 'सक्रिय फसलें', 'सक्रिय लागवडी'],
    'v4.farms.soilTested': ['Soil tests recorded', 'दर्ज मिट्टी जाँचें', 'नोंदवलेल्या माती तपासण्या'],
    'v4.farms.quickSim': ['Simulate today\'s water', 'आज का पानी सिमुलेट करें', 'आजचे पाणी सिम्युलेट करा'],

    // ---- advisor / decision backend key compatibility ----
    'decision.irrigate.title': ['Consider irrigating today (about {depthMm} mm)', 'आज सिंचाई पर विचार करें (लगभग {depthMm} मिमी)', 'आज सिंचनाचा विचार करा (सुमारे {depthMm} मिमी)'],
    'decision.delay_rain.title': ['Consider waiting – rain expected ({expectedRainMm} mm)', 'रुकने पर विचार करें – बारिश अपेक्षित ({expectedRainMm} मिमी)', 'थांबण्याचा विचार करा – पाऊस अपेक्षित ({expectedRainMm} मिमी)'],
    'decision.heat_stress.title': ['Heat stress risk at flowering', 'फूल अवस्था में गर्मी का जोखिम', 'फुलोरा अवस्थेत उष्णतेचा धोका'],
    'decision.fungal_risk.title': ['Weather favours fungal disease', 'मौसम फफूंद रोग के अनुकूल है', 'हवामान बुरशीजन्य रोगास अनुकूल आहे'],
    'decision.no_spray.title': ['Avoid spraying now (rain or wind)', 'अभी छिड़काव से बचें (बारिश या हवा)', 'आता फवारणी टाळा (पाऊस किंवा वारा)'],
    'decision.fert_timing.title': ['Consider postponing fertilizer', 'खाद टालने पर विचार करें', 'खत पुढे ढकलण्याचा विचार करा'],
    'decision.soil_test.title': ['Get a soil test', 'मिट्टी की जाँच कराएँ', 'माती तपासणी करून घ्या'],
    'decision.tasks_due.title': ['Calendar tasks are due', 'कैलेंडर कार्य बाकी हैं', 'कॅलेंडर कामे देय आहेत'],
    'decision.next_crop.title': ['Plan the next crop', 'अगली फसल की योजना बनाएँ', 'पुढील पिकाचे नियोजन करा']
  };

  var en = {}, hi = {}, mr = {};
  Object.keys(K).forEach(function (k) { en[k] = K[k][0]; hi[k] = K[k][1]; mr[k] = K[k][2]; });
  var I = g.AgroNex.i18n;
  I.register('en', en);
  I.register('hi', hi);
  I.register('mr', mr);
  if (typeof module !== 'undefined' && module.exports) module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);
