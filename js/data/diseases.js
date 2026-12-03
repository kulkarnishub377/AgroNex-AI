/*
 * AgroNex AI - disease knowledge keyed by PlantVillage class label (22 classes).
 * AgroNex.data.diseases[classLabel] = {classLabel, cropKey, diseaseKey, isHealthy, group,
 *   name{en,hi,mr}, symptoms{en,hi,mr},
 *   advice:{confirmSteps[], organic[], chemical[], prevention[]}}   (each item is {en,hi,mr})
 * Advice is general guidance only: no dosages, chemical items always point to local guidance.
 * cropKey values exist in AgroNex.data.cropsCatalog (PlantVillage 'Corn_(maize)' -> 'maize', 'Grape' -> 'grapes').
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};

  function T(en, hi, mr) { return { en: en, hi: hi, mr: mr }; }

  var CHEMICAL = T(
    'If the problem is confirmed and spreading, consult your local agriculture officer or Krishi Vigyan Kendra (KVK) for approved products and safe use. No product names or dosages are given here.',
    'यदि समस्या पुष्टि हो और फैल रही हो, तो स्वीकृत उत्पादों और सुरक्षित उपयोग के लिए अपने स्थानीय कृषि अधिकारी या कृषि विज्ञान केंद्र (KVK) से सलाह लें। यहाँ कोई उत्पाद नाम या मात्रा नहीं दी गई है।',
    'समस्येची खात्री झाल्यास व ती पसरत असल्यास, मान्यताप्राप्त उत्पादने व सुरक्षित वापरासाठी स्थानिक कृषी अधिकारी किंवा कृषी विज्ञान केंद्राचा (KVK) सल्ला घ्या. येथे उत्पादनांची नावे किंवा मात्रा दिलेली नाही.'
  );

  var GROUPS = {
    fungal: {
      confirmSteps: [
        T('Check both sides of several leaves and note whether spots have rings, fuzzy growth or yellow halos.', 'कई पत्तियों के दोनों ओर देखें कि धब्बों में छल्ले, रोएँदार फफूंद या पीला घेरा है या नहीं।', 'अनेक पानांच्या दोन्ही बाजू तपासा आणि ठिपक्यांभोवती वलये, बुरशीची लव किंवा पिवळी कडा आहे का ते पाहा.'),
        T('Compare with a trusted photo guide, or show the plant to your local agriculture office or KVK before acting.', 'कार्रवाई से पहले किसी भरोसेमंद फोटो गाइड से मिलान करें, या पौधा स्थानीय कृषि कार्यालय/KVK को दिखाएँ।', 'कृती करण्यापूर्वी विश्वासार्ह फोटो मार्गदर्शकाशी तुलना करा किंवा रोप स्थानिक कृषी कार्यालय/KVK ला दाखवा.'),
        T('Look at nearby plants to see how widely it has spread.', 'आसपास के पौधों को देखें कि यह कितना फैला है।', 'जवळची झाडे पाहून तो किती पसरला आहे ते तपासा.')
      ],
      organic: [
        T('Remove and destroy badly affected leaves; do not put them in compost.', 'ज्यादा प्रभावित पत्तियाँ तोड़कर नष्ट करें; खाद के गड्ढे में न डालें।', 'जास्त बाधित पाने काढून नष्ट करा; कंपोस्टमध्ये टाकू नका.'),
        T('Improve air flow by proper spacing and pruning; water at the base in the morning, not on the leaves.', 'उचित दूरी और छँटाई से हवा का प्रवाह बढ़ाएँ; पानी सुबह जड़ के पास दें, पत्तियों पर नहीं।', 'योग्य अंतर व छाटणी करून हवा खेळती ठेवा; पाणी सकाळी बुंध्याजवळ द्या, पानांवर नको.'),
        T('Consider locally recommended bio-control options (for example Trichoderma-based products) after checking with local guidance.', 'स्थानीय सलाह लेकर जैविक नियंत्रण विकल्पों (जैसे ट्राइकोडर्मा आधारित) पर विचार करें।', 'स्थानिक सल्ला घेऊन जैविक नियंत्रणाचे पर्याय (उदा. ट्रायकोडर्मा आधारित) विचारात घ्या.')
      ],
      prevention: [
        T('Use healthy seed or seedlings and resistant varieties where available.', 'स्वस्थ बीज/पौध और उपलब्ध होने पर प्रतिरोधी किस्में उपयोग करें।', 'निरोगी बियाणे/रोपे व उपलब्ध असल्यास प्रतिकारक्षम वाण वापरा.'),
        T('Rotate crops and avoid watering late in the day.', 'फसल चक्र अपनाएँ और दिन में देर से सिंचाई न करें।', 'पीक फेरपालट करा आणि दिवसाच्या उशिरा पाणी देणे टाळा.'),
        T('Keep the field free of crop residue and weeds.', 'खेत को फसल अवशेष और खरपतवार से मुक्त रखें।', 'शेत पीक अवशेष व तणमुक्त ठेवा.')
      ]
    },
    bacterial: {
      confirmSteps: [
        T('Look for small, dark, water-soaked spots on leaves (and fruit) that may have a yellow halo.', 'पत्तियों (और फलों) पर छोटे, गहरे, पानी भीगे धब्बे देखें जिनके चारों ओर पीला घेरा हो सकता है।', 'पानांवर (व फळांवर) लहान, गडद, पाणथळ ठिपके पाहा, ज्यांच्याभोवती पिवळी कडा असू शकते.'),
        T('Spots often appear after rain or overhead watering; note recent weather.', 'धब्बे अक्सर बारिश या ऊपर से सिंचाई के बाद दिखते हैं; हाल का मौसम नोट करें।', 'ठिपके बहुधा पाऊस किंवा वरून पाणी दिल्यानंतर दिसतात; अलीकडील हवामान नोंदवा.'),
        T('Confirm with your local agriculture office or KVK before treating.', 'उपचार से पहले स्थानीय कृषि कार्यालय/KVK से पुष्टि करें।', 'उपचारापूर्वी स्थानिक कृषी कार्यालय/KVK कडून खात्री करा.')
      ],
      organic: [
        T('Remove and destroy infected leaves or plants; avoid working in the field when plants are wet.', 'संक्रमित पत्तियाँ या पौधे हटाकर नष्ट करें; पौधे गीले हों तब खेत में काम न करें।', 'बाधित पाने किंवा झाडे काढून नष्ट करा; झाडे ओली असताना शेतात काम करू नका.'),
        T('Clean tools and hands between plants.', 'पौधों के बीच औज़ार और हाथ साफ़ करें।', 'झाडांमध्ये अवजारे व हात स्वच्छ करा.')
      ],
      prevention: [
        T('Use certified disease-free seed or seedlings.', 'प्रमाणित रोगमुक्त बीज या पौध उपयोग करें।', 'प्रमाणित रोगमुक्त बियाणे किंवा रोपे वापरा.'),
        T('Prefer drip or base watering over sprinklers; rotate with non-host crops.', 'फव्वारे की बजाय ड्रिप या जड़ के पास सिंचाई करें; गैर-पोषी फसलों से चक्र अपनाएँ।', 'तुषार ऐवजी ठिबक किंवा बुंध्याजवळ पाणी द्या; अपोषक पिकांसह फेरपालट करा.')
      ]
    },
    viral: {
      confirmSteps: [
        T('Look for mottled light/dark green leaves, curling, yellowing or stunted growth, often on young leaves first.', 'हल्के/गहरे हरे चितकबरे पत्ते, मुड़ना, पीलापन या बौनापन देखें, अक्सर नई पत्तियों पर पहले।', 'फिकट/गडद हिरवी ठिपकेदार पाने, वळणे, पिवळेपणा किंवा खुंटलेली वाढ पाहा, बहुधा आधी कोवळ्या पानांवर.'),
        T('Check the underside of leaves for tiny whiteflies or aphids that can spread the virus.', 'पत्तियों के नीचे छोटी सफेद मक्खी या माहू देखें जो विषाणु फैला सकते हैं।', 'विषाणू पसरवणाऱ्या लहान पांढरी माशी किंवा मावा यांसाठी पानांच्या खालची बाजू तपासा.'),
        T('Viral symptoms can look like nutrient problems; confirm with a local expert.', 'विषाणु के लक्षण पोषक तत्वों की कमी जैसे लग सकते हैं; स्थानीय विशेषज्ञ से पुष्टि करें।', 'विषाणूची लक्षणे अन्नद्रव्य कमतरतेसारखी दिसू शकतात; स्थानिक तज्ज्ञाकडून खात्री करा.')
      ],
      organic: [
        T('Remove and destroy infected plants early; there is no cure once a plant is infected.', 'संक्रमित पौधे जल्दी हटाकर नष्ट करें; संक्रमण के बाद इलाज संभव नहीं है।', 'बाधित झाडे लवकर काढून नष्ट करा; एकदा लागण झाल्यावर इलाज नाही.'),
        T('Reduce insect vectors: yellow sticky traps, weed control and locally advised neem-based options.', 'वाहक कीट कम करें: पीले चिपचिपे जाल, खरपतवार नियंत्रण और स्थानीय सलाह अनुसार नीम आधारित विकल्प।', 'वाहक कीड कमी करा: पिवळे चिकट सापळे, तण नियंत्रण आणि स्थानिक सल्ल्यानुसार निंबोळी आधारित पर्याय.')
      ],
      prevention: [
        T('Use virus-free seedlings and tolerant varieties; protect nurseries with fine nets.', 'विषाणु-मुक्त पौध और सहनशील किस्में लें; नर्सरी को महीन जाली से ढकें।', 'विषाणूमुक्त रोपे व सहनशील वाण वापरा; रोपवाटिका बारीक जाळीने झाका.'),
        T('Wash hands and tools after handling plants, and control weeds around the field.', 'पौधों को छूने के बाद हाथ और औज़ार धोएँ, और खेत के आसपास खरपतवार नियंत्रित करें।', 'झाडे हाताळल्यानंतर हात व अवजारे धुवा आणि शेताभोवती तण नियंत्रित करा.')
      ]
    },
    mite: {
      confirmSteps: [
        T('Look under leaves for tiny moving dots and fine webbing; a hand lens helps.', 'पत्तियों के नीचे छोटे हिलते बिंदु और महीन जाला देखें; आवर्धक lens मदद करता है।', 'पानांच्या खाली लहान हलणारे ठिपके व बारीक जाळे पाहा; भिंग उपयुक्त ठरते.'),
        T('Tap a leaf over white paper to see if tiny mites fall off.', 'सफेद कागज पर पत्ती थपथपाएँ और देखें कि छोटे माइट गिरते हैं या नहीं।', 'पांढऱ्या कागदावर पान झटका आणि लहान कोळी पडतात का ते पाहा.'),
        T('Hot, dry, dusty conditions favour mites; note recent weather.', 'गर्म, सूखा और धूल भरा मौसम माइट के लिए अनुकूल है; हाल का मौसम नोट करें।', 'उष्ण, कोरडे व धुळीचे हवामान कोळीला अनुकूल असते; अलीकडील हवामान नोंदवा.')
      ],
      organic: [
        T('Spray plants with a strong jet of water to knock mites off; repeat as needed.', 'तेज पानी की धार से माइट गिराएँ; आवश्यकतानुसार दोहराएँ।', 'जोरदार पाण्याच्या फवाऱ्याने कोळी पाडा; गरजेनुसार पुन्हा करा.'),
        T('Conserve natural predators and consider locally advised neem-based options.', 'प्राकृतिक शत्रु कीटों को बचाएँ और स्थानीय सलाह अनुसार नीम आधारित विकल्प देखें।', 'नैसर्गिक शत्रू कीटक जपा आणि स्थानिक सल्ल्यानुसार निंबोळी आधारित पर्याय विचारात घ्या.')
      ],
      prevention: [
        T('Avoid water stress and dust; scout weekly in hot dry spells.', 'पानी की कमी और धूल से बचें; गर्म सूखे दौर में साप्ताहिक निरीक्षण करें।', 'पाण्याचा ताण व धूळ टाळा; उष्ण कोरड्या काळात दर आठवड्याला पाहणी करा.')
      ]
    },
    healthy: {
      confirmSteps: [
        T('Check more leaves from different plants; one photo may not show everything.', 'अलग-अलग पौधों की और पत्तियाँ जाँचें; एक फोटो में सब कुछ नहीं दिखता।', 'वेगवेगळ्या झाडांची आणखी पाने तपासा; एका फोटोत सर्व दिसत नाही.')
      ],
      organic: [
        T('No treatment suggested; keep up regular scouting.', 'किसी उपचार की आवश्यकता नहीं दिखती; नियमित निरीक्षण जारी रखें।', 'उपचाराची गरज दिसत नाही; नियमित पाहणी सुरू ठेवा.')
      ],
      prevention: [
        T('Maintain balanced nutrition, good drainage and field hygiene.', 'संतुलित पोषण, अच्छा जल निकास और खेत की स्वच्छता बनाए रखें।', 'संतुलित अन्नद्रव्ये, चांगला निचरा व शेताची स्वच्छता ठेवा.')
      ]
    }
  };

  // [classLabel, cropKey, diseaseKey, group, name, symptoms]
  var ROWS = [
    ['Tomato___Late_blight', 'tomato', 'late_blight', 'fungal', T('Late blight', 'पछेती झुलसा', 'उशिरा येणारा करपा'),
      T('Large greasy dark-green to brown patches on leaves and stems, white mould underneath in humid weather, firm brown rot on fruit.', 'पत्तियों और तनों पर बड़े तैलीय गहरे हरे से भूरे धब्बे, नमी में नीचे सफेद फफूंद, फलों पर कठोर भूरा सड़न।', 'पाने व खोडावर मोठे तेलकट गडद हिरवे ते तपकिरी डाग, दमट हवामानात खाली पांढरी बुरशी, फळांवर कडक तपकिरी कूज.')],
    ['Tomato___Early_blight', 'tomato', 'early_blight', 'fungal', T('Early blight', 'अगेती झुलसा', 'लवकर येणारा करपा'),
      T('Brown spots with ring-like (target) patterns, first on older lower leaves, with yellowing around them.', 'पुरानी निचली पत्तियों पर पहले छल्लेदार भूरे धब्बे, चारों ओर पीलापन।', 'जुन्या खालच्या पानांवर आधी वलयाकार तपकिरी ठिपके, भोवती पिवळेपणा.')],
    ['Tomato___Bacterial_spot', 'tomato', 'bacterial_spot', 'bacterial', T('Bacterial spot', 'जीवाणु धब्बा रोग', 'जिवाणूजन्य ठिपके'),
      T('Small dark, water-soaked, slightly raised spots on leaves and fruit.', 'पत्तियों और फलों पर छोटे गहरे, पानी भीगे, हल्के उभरे धब्बे।', 'पाने व फळांवर लहान गडद, पाणथळ, किंचित उंचवट्याचे ठिपके.')],
    ['Tomato___Leaf_Mold', 'tomato', 'leaf_mold', 'fungal', T('Leaf mold', 'पत्ती फफूंद', 'पानावरील बुरशी (लीफ मोल्ड)'),
      T('Pale yellow patches on the upper leaf surface with olive-green velvety mould underneath.', 'पत्ती की ऊपरी सतह पर हल्के पीले धब्बे और नीचे जैतूनी हरी मखमली फफूंद।', 'पानाच्या वरच्या बाजूस फिकट पिवळे डाग व खाली जैतुनी हिरवी मखमली बुरशी.')],
    ['Tomato___Septoria_leaf_spot', 'tomato', 'septoria_leaf_spot', 'fungal', T('Septoria leaf spot', 'सेप्टोरिया पत्ती धब्बा', 'सेप्टोरिया पानांवरील ठिपके'),
      T('Many small round spots with grey centres and dark edges, mostly on lower leaves.', 'मुख्यतः निचली पत्तियों पर धूसर केंद्र और गहरे किनारे वाले कई छोटे गोल धब्बे।', 'प्रामुख्याने खालच्या पानांवर राखाडी मध्य व गडद कडा असलेले अनेक लहान गोल ठिपके.')],
    ['Tomato___Spider_mites Two-spotted_spider_mite', 'tomato', 'spider_mites', 'mite', T('Spider mites', 'मकड़ी माइट', 'कोळी (माइट्स)'),
      T('Fine yellow speckling, webbing under leaves, leaves turning bronze and dry.', 'महीन पीले चकत्ते, पत्तियों के नीचे जाला, पत्तियाँ कांस्य रंग की होकर सूखती हैं।', 'बारीक पिवळे ठिपके, पानांखाली जाळे, पाने कांस्य रंगाची होऊन वाळतात.')],
    ['Tomato___Target_Spot', 'tomato', 'target_spot', 'fungal', T('Target spot', 'टारगेट स्पॉट', 'टार्गेट स्पॉट'),
      T('Brown spots with lighter centres and rings on leaves, sometimes on fruit.', 'पत्तियों (कभी-कभी फलों) पर हल्के केंद्र और छल्लों वाले भूरे धब्बे।', 'पानांवर (कधी फळांवर) फिकट मध्य व वलये असलेले तपकिरी ठिपके.')],
    ['Tomato___Tomato_Yellow_Leaf_Curl_Virus', 'tomato', 'yellow_leaf_curl_virus', 'viral', T('Yellow leaf curl virus', 'पीला पत्ती मोड़ विषाणु', 'पिवळा पानवळण विषाणू'),
      T('Upward curling and yellowing of leaf edges, stunted plants, few fruits; spread by whiteflies.', 'पत्तियों के किनारे ऊपर मुड़ना और पीले होना, बौने पौधे, कम फल; सफेद मक्खी से फैलता है।', 'पानांच्या कडा वर वळणे व पिवळ्या होणे, खुंटलेली झाडे, कमी फळे; पांढऱ्या माशीमुळे पसरतो.')],
    ['Tomato___Tomato_mosaic_virus', 'tomato', 'mosaic_virus', 'viral', T('Mosaic virus', 'मोज़ेक विषाणु', 'मोझॅक विषाणू'),
      T('Light and dark green mottling, distorted narrow leaves, reduced growth.', 'हल्के-गहरे हरे चितकबरे निशान, विकृत संकरी पत्तियाँ, कम बढ़वार।', 'फिकट-गडद हिरवे ठिपके, विकृत अरुंद पाने, कमी वाढ.')],
    ['Tomato___healthy', 'tomato', 'healthy', 'healthy', T('Healthy', 'स्वस्थ', 'निरोगी'),
      T('Leaves look evenly green with no spots, lesions or mould.', 'पत्तियाँ समान हरी हैं, कोई धब्बा, घाव या फफूंद नहीं।', 'पाने एकसारखी हिरवी, कोणतेही ठिपके, जखमा किंवा बुरशी नाही.')],
    ['Potato___Early_blight', 'potato', 'early_blight', 'fungal', T('Early blight', 'अगेती झुलसा', 'लवकर येणारा करपा'),
      T('Dark brown spots with concentric rings on older leaves, leaves yellow and dry.', 'पुरानी पत्तियों पर संकेंद्री छल्लों वाले गहरे भूरे धब्बे, पत्तियाँ पीली होकर सूखती हैं।', 'जुन्या पानांवर वलयांसह गडद तपकिरी ठिपके, पाने पिवळी होऊन वाळतात.')],
    ['Potato___Late_blight', 'potato', 'late_blight', 'fungal', T('Late blight', 'पछेती झुलसा', 'उशिरा येणारा करपा'),
      T('Water-soaked dark patches that spread fast in cool wet weather, white mould underneath, tubers may rot.', 'ठंडे गीले मौसम में तेजी से फैलने वाले पानी भीगे गहरे धब्बे, नीचे सफेद फफूंद, कंद सड़ सकते हैं।', 'थंड ओल्या हवामानात वेगाने पसरणारे पाणथळ गडद डाग, खाली पांढरी बुरशी, कंद कुजू शकतात.')],
    ['Potato___healthy', 'potato', 'healthy', 'healthy', T('Healthy', 'स्वस्थ', 'निरोगी'),
      T('Leaves look evenly green with no spots or lesions.', 'पत्तियाँ समान हरी हैं, कोई धब्बा या घाव नहीं।', 'पाने एकसारखी हिरवी, ठिपके किंवा जखमा नाहीत.')],
    ['Corn_(maize)___Common_rust_', 'maize', 'common_rust', 'fungal', T('Common rust', 'सामान्य रतुआ', 'तांबेरा'),
      T('Small reddish-brown raised pustules scattered on both leaf surfaces.', 'दोनों सतहों पर बिखरे छोटे लाल-भूरे उभरे दाने।', 'पानांच्या दोन्ही बाजूंवर विखुरलेले लहान तांबूस-तपकिरी उंचवटे.')],
    ['Corn_(maize)___Northern_Leaf_Blight', 'maize', 'northern_leaf_blight', 'fungal', T('Northern leaf blight', 'उत्तरी पत्ती झुलसा', 'उत्तरेकडील पान करपा'),
      T('Long cigar-shaped grey-green to tan lesions on leaves.', 'पत्तियों पर लंबे सिगार जैसे धूसर-हरे से भूरे घाव।', 'पानांवर लांब सिगारच्या आकाराचे राखाडी-हिरवे ते तपकिरी चट्टे.')],
    ['Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot', 'maize', 'gray_leaf_spot', 'fungal', T('Gray leaf spot', 'धूसर पत्ती धब्बा', 'राखाडी पान ठिपके'),
      T('Narrow rectangular tan-grey lesions running between leaf veins.', 'शिराओं के बीच संकरे आयताकार भूरे-धूसर घाव।', 'शिरांमध्ये अरुंद आयताकृती तपकिरी-राखाडी चट्टे.')],
    ['Corn_(maize)___healthy', 'maize', 'healthy', 'healthy', T('Healthy', 'स्वस्थ', 'निरोगी'),
      T('Leaves look evenly green with no lesions or pustules.', 'पत्तियाँ समान हरी हैं, कोई घाव या दाने नहीं।', 'पाने एकसारखी हिरवी, चट्टे किंवा उंचवटे नाहीत.')],
    ['Apple___Apple_scab', 'apple', 'apple_scab', 'fungal', T('Apple scab', 'सेब का स्कैब', 'सफरचंद खपली रोग'),
      T('Olive-green to dark scabby spots on leaves and fruit, leaves may curl and drop.', 'पत्तियों और फलों पर जैतूनी हरे से गहरे खुरदरे धब्बे, पत्तियाँ मुड़कर गिर सकती हैं।', 'पाने व फळांवर जैतुनी हिरवे ते गडद खरबरीत ठिपके, पाने वळून गळू शकतात.')],
    ['Apple___healthy', 'apple', 'healthy', 'healthy', T('Healthy', 'स्वस्थ', 'निरोगी'),
      T('Leaves look evenly green with no scabs or spots.', 'पत्तियाँ समान हरी हैं, कोई स्कैब या धब्बा नहीं।', 'पाने एकसारखी हिरवी, खपल्या किंवा ठिपके नाहीत.')],
    ['Grape___Black_rot', 'grapes', 'black_rot', 'fungal', T('Black rot', 'ब्लैक रॉट', 'काळी कूज'),
      T('Brown leaf spots with dark borders, and berries that shrivel into hard black mummies.', 'गहरे किनारे वाले भूरे पत्ती धब्बे, और अंगूर सिकुड़कर कठोर काले हो जाते हैं।', 'गडद कडा असलेले तपकिरी पानांवरील ठिपके, आणि द्राक्षे आकसून कडक काळी होतात.')],
    ['Grape___healthy', 'grapes', 'healthy', 'healthy', T('Healthy', 'स्वस्थ', 'निरोगी'),
      T('Leaves and berries look normal with no spots or rot.', 'पत्तियाँ और अंगूर सामान्य हैं, कोई धब्बा या सड़न नहीं।', 'पाने व द्राक्षे सामान्य, ठिपके किंवा कूज नाही.')],
    ['Soybean___healthy', 'soybean', 'healthy', 'healthy', T('Healthy', 'स्वस्थ', 'निरोगी'),
      T('Leaves look evenly green with no spots or lesions.', 'पत्तियाँ समान हरी हैं, कोई धब्बा या घाव नहीं।', 'पाने एकसारखी हिरवी, ठिपके किंवा जखमा नाहीत.')]
  ];

  function cloneList(a) { return a.map(function (x) { return { en: x.en, hi: x.hi, mr: x.mr }; }); }

  var out = {};
  ROWS.forEach(function (r) {
    var g = GROUPS[r[3]], healthy = r[3] === 'healthy';
    out[r[0]] = {
      classLabel: r[0], cropKey: r[1], diseaseKey: r[2], isHealthy: healthy, group: r[3],
      name: r[4], symptoms: r[5],
      advice: {
        confirmSteps: cloneList(g.confirmSteps),
        organic: cloneList(g.organic),
        chemical: healthy ? [] : cloneList([CHEMICAL]),
        prevention: cloneList(g.prevention)
      }
    };
  });
  root.AgroNex.data.diseases = out;
})(typeof window !== 'undefined' ? window : globalThis);
