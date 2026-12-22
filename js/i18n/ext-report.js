/* AgroNex AI - trilingual strings ([en, hi, mr]) for the printable farm report. */
(function (g) {
  'use strict';
  var K = {
    'nav.report': ['Farm Report', 'खेत रिपोर्ट', 'शेत अहवाल'],
    'report.title': ['Farm report', 'खेत की रिपोर्ट', 'शेताचा अहवाल'],
    'report.subtitle': ['For the farm chosen in the menu. Print it or save it as a PDF.', 'मेनू में चुने गए खेत की। प्रिंट करें या PDF के रूप में सहेजें।', 'मेनूमध्ये निवडलेल्या शेताचा. प्रिंट करा किंवा PDF म्हणून जतन करा.'],
    'report.print': ['Print or save PDF', 'प्रिंट या PDF सहेजें', 'प्रिंट करा किंवा PDF जतन करा'],
    'report.made': ['Made on {date}', '{date} को बनाई', '{date} रोजी तयार'],
    'report.farm': ['Farm', 'खेत', 'शेत'],
    'report.place': ['Place', 'स्थान', 'ठिकाण'],
    'report.area': ['Area', 'क्षेत्र', 'क्षेत्र'],
    'report.soil': ['Soil', 'मिट्टी', 'माती'],
    'report.method': ['Irrigation', 'सिंचाई', 'सिंचन'],
    'report.soilTest': ['Soil test', 'मिट्टी जाँच', 'माती तपासणी'],
    'report.crops': ['Crops', 'फसलें', 'पिके'],
    'report.sown': ['Sown', 'बुवाई', 'पेरणी'],
    'report.status': ['Status', 'स्थिति', 'स्थिती'],
    'report.advice': ['Current advice', 'मौजूदा सलाह', 'सध्याचा सल्ला'],
    'report.tasks': ['Tasks in the next 14 days', 'अगले 14 दिन के काम', 'पुढील 14 दिवसांतील कामे'],
    'report.task': ['Task', 'काम', 'काम'],
    'report.date': ['Date', 'तारीख', 'तारीख'],
    'report.noTasks': ['No tasks in the next 14 days.', 'अगले 14 दिन में कोई काम नहीं।', 'पुढील 14 दिवसांत काम नाही.'],
    'report.weather': ['Weather, 7 days', 'मौसम, 7 दिन', 'हवामान, 7 दिवस'],
    'report.sampleWeather': ['Sample weather, not a live forecast.', 'नमूना मौसम, ताज़ा पूर्वानुमान नहीं।', 'नमुना हवामान, ताजा अंदाज नाही.'],
    'report.scans': ['Leaf scans', 'पत्ती स्कैन', 'पान स्कॅन'],
    'report.match': ['Possible match', 'संभावित मिलान', 'संभाव्य जुळणी'],
    'report.sample': ['Sample', 'नमूना', 'नमुना'],
    'report.noScans': ['No leaf scans yet.', 'अभी कोई पत्ती स्कैन नहीं।', 'अजून पान स्कॅन नाही.'],
    'report.disclaimer': ['Computer estimates from the data entered. Not a certificate and not agronomic advice; confirm with your KVK or agriculture officer.', 'दर्ज जानकारी पर आधारित कंप्यूटर अनुमान। यह प्रमाणपत्र या कृषि सलाह नहीं है; KVK या कृषि अधिकारी से पुष्टि करें।', 'दिलेल्या माहितीवर आधारित संगणकीय अंदाज. हे प्रमाणपत्र किंवा कृषी सल्ला नाही; KVK किंवा कृषी अधिकाऱ्याकडून खात्री करा.'],
    'report.demo': ['Made in demo mode with sample data.', 'डेमो मोड में नमूना डेटा से बनी।', 'डेमो मोडमध्ये नमुना डेटावरून तयार.']
  };
  var en = {}, hi = {}, mr = {};
  Object.keys(K).forEach(function (k) { en[k] = K[k][0]; hi[k] = K[k][1]; mr[k] = K[k][2]; });
  var I = g.AgroNex.i18n;
  I.register('en', en);
  I.register('hi', hi);
  I.register('mr', mr);
})(typeof window !== 'undefined' ? window : globalThis);
