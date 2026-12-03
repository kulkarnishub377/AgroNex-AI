/* AgroNex AI - soil types with typical volumetric field capacity (fc) and wilting point (wp), m3/m3. Typical values, not calibrated. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};
  root.AgroNex.data.soils = {
    black: {
      key: 'black', fc: 0.40, wp: 0.22,
      name: { en: 'Black (Regur)', hi: 'काली (रेगुर)', mr: 'काळी (रेगुर)' },
      desc: { en: 'Clay-rich, holds a lot of water, cracks when dry.', hi: 'चिकनी, अधिक पानी रोकती है, सूखने पर दरारें पड़ती हैं।', mr: 'चिकणमय, भरपूर पाणी धरून ठेवते, कोरडी झाल्यावर भेगा पडतात.' }
    },
    clay_loam: {
      key: 'clay_loam', fc: 0.32, wp: 0.17,
      name: { en: 'Clay loam', hi: 'चिकनी दोमट', mr: 'चिकण पोयटा' },
      desc: { en: 'Good water holding with moderate drainage.', hi: 'अच्छी जल धारण क्षमता, मध्यम जल निकास।', mr: 'पाणी धरून ठेवण्याची चांगली क्षमता, मध्यम निचरा.' }
    },
    loam: {
      key: 'loam', fc: 0.27, wp: 0.12,
      name: { en: 'Loam', hi: 'दोमट', mr: 'पोयटा' },
      desc: { en: 'Balanced mix of sand, silt and clay.', hi: 'रेत, गाद और चिकनी मिट्टी का संतुलित मिश्रण।', mr: 'वाळू, गाळ आणि चिकणमातीचे संतुलित मिश्रण.' }
    },
    alluvial: {
      key: 'alluvial', fc: 0.30, wp: 0.14,
      name: { en: 'Alluvial', hi: 'जलोढ़', mr: 'गाळाची' },
      desc: { en: 'River-deposited, fertile, medium water holding.', hi: 'नदी द्वारा जमा, उपजाऊ, मध्यम जल धारण।', mr: 'नदीने साचवलेली, सुपीक, मध्यम पाणी धारण.' }
    },
    red: {
      key: 'red', fc: 0.22, wp: 0.10,
      name: { en: 'Red', hi: 'लाल', mr: 'लाल' },
      desc: { en: 'Lighter texture, drains quickly, lower fertility.', hi: 'हल्की बनावट, जल्दी पानी निकलता है, कम उपजाऊ।', mr: 'हलकी रचना, पाणी लवकर निचरते, कमी सुपीक.' }
    },
    sandy: {
      key: 'sandy', fc: 0.10, wp: 0.05,
      name: { en: 'Sandy', hi: 'रेतीली', mr: 'वालुकामय' },
      desc: { en: 'Drains very fast, holds little water; needs frequent light irrigation.', hi: 'बहुत जल्दी पानी निकलता है, कम पानी रोकती है; बार-बार हल्की सिंचाई चाहिए।', mr: 'पाणी खूप लवकर निचरते, कमी पाणी धरते; वारंवार हलके पाणी द्यावे लागते.' }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
