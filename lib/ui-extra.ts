import type { Language } from "./languages";

export interface ExtraUI {
  missing: string;
  ambiguous: string;
  needsConfirmation: string;
  blindRoomBtn: string;
  demoBtn: string;
  demoModeBadge: string;
  blindRoomBadge: string;
  sealedLinkBadge: string;
  snapshotBadge: string;
  runLiveAi: string;
  audioDisclosure: string;
  translateQuestion: string;
  financialImpact: string;
  sourceExcerpts: string;
  whyFlagged: string;
  receiptId: string;
  version: string;
  confirmedAt: string;
  legalDisclaimer: string;
  recheckBtn: string;
  changeHistory: string;
  evidenceSummary: string;
}

const EN: ExtraUI = {
  missing: "Missing",
  ambiguous: "Ambiguous",
  needsConfirmation: "Confirm",
  blindRoomBtn: "Blind room",
  demoBtn: "Interactive demo",
  demoModeBadge: "Single-device demo mode",
  blindRoomBadge: "Blind two-device room",
  sealedLinkBadge: "Encrypted sealed link",
  snapshotBadge: "Pre-captured AI snapshot",
  runLiveAi: "Run live AI",
  audioDisclosure: "Recording sends audio to Sarvam only when you tap record or upload.",
  translateQuestion: "Translate question",
  financialImpact: "Financial impact",
  sourceExcerpts: "Source excerpts",
  whyFlagged: "Why flagged",
  receiptId: "Receipt ID",
  version: "Version",
  confirmedAt: "Confirmed",
  legalDisclaimer:
    "Informal agreement record created on PAKKA?. Not a legally certified contract, notarized deed, stamp-duty instrument, or verified electronic signature.",
  recheckBtn: "Check clarity",
  changeHistory: "Change history",
  evidenceSummary: "Original evidence",
};

export const EXTRA_UI: Record<Language, ExtraUI> = {
  en: EN,
  hi: {
    ...EN,
    missing: "अनुपस्थित",
    ambiguous: "संदिग्ध",
    needsConfirmation: "पुष्टि करें",
    blindRoomBtn: "गोपनीय रूम",
    demoBtn: "इंटरैक्टिव डेमो",
    demoModeBadge: "सिंगल-डिवाइस डेमो मोड",
    blindRoomBadge: "दो-डिवाइस गोपनीय रूम",
    sealedLinkBadge: "एन्क्रिप्टेड सीलबंद लिंक",
    snapshotBadge: "पहले से कैप्चर किया गया AI स्नैपशॉट",
    runLiveAi: "लाइव AI चलाएँ",
    audioDisclosure: "रिकॉर्ड या अपलोड करने पर ही ऑडियो Sarvam को भेजा जाता है।",
    translateQuestion: "प्रश्न अनुवाद करें",
    financialImpact: "वित्तीय प्रभाव",
    sourceExcerpts: "मूल अंश",
    whyFlagged: "क्यों चिह्नित किया गया",
    receiptId: "रसीद ID",
    version: "संस्करण",
    confirmedAt: "पुष्टि समय",
    legalDisclaimer:
      "यह PAKKA? पर बना अनौपचारिक सहमति रिकॉर्ड है। यह कानूनी रूप से प्रमाणित अनुबंध या इलेक्ट्रॉनिक हस्ताक्षर नहीं है।",
    recheckBtn: "स्पष्टता जाँचें",
    changeHistory: "बदलाव इतिहास",
    evidenceSummary: "मूल साक्ष्य",
  },
  gu: {
    ...EN,
    missing: "ગાયબ",
    ambiguous: "અસ્પષ્ટ",
    needsConfirmation: "ખાતરી કરો",
    blindRoomBtn: "ખાનગી રૂમ",
    demoBtn: "ઇન્ટરેક્ટિવ ડેમો",
    demoModeBadge: "સિંગલ-ડિવાઇસ ડેમો મોડ",
    blindRoomBadge: "બે-ડિવાઇસ ખાનગી રૂમ",
    sealedLinkBadge: "એન્ક્રિપ્ટેડ લિંક",
    runLiveAi: "લાઇવ AI ચલાવો",
    audioDisclosure: "રેકોર્ડ અથવા અપલોડ કરતી વખતે જ ઓડિયો Sarvam ને મોકલાય છે.",
    translateQuestion: "પ્રશ્ન ભાષાંતર કરો",
    financialImpact: "નાણાકીય અસર",
    sourceExcerpts: "મૂળ અંશ",
    receiptId: "રસીદ ID",
    version: "આવૃત્તિ",
    confirmedAt: "ખાતરી સમય",
    recheckBtn: "સ્પષ્ટતા તપાસો",
    legalDisclaimer:
      "આ PAKKA? પર બનાવેલ અનૌપચારિક સમજૂતી નોંધ છે. તે કાયદેસર પ્રમાણિત કરાર નથી.",
  },
  mr: {
    ...EN,
    missing: "गहाळ",
    ambiguous: "संदिग्ध",
    needsConfirmation: "निश्चित करा",
    blindRoomBtn: "गोपनीय रूम",
    demoBtn: "इंटरअ‍ॅक्टिव्ह डेमो",
    demoModeBadge: "सिंगल-डिव्हाइस डेमो मोड",
    blindRoomBadge: "दोन-डिव्हाइस गोपनीय रूम",
    sealedLinkBadge: "एन्क्रिप्टेड लिंक",
    runLiveAi: "लाइव्ह AI चालवा",
    audioDisclosure: "रेकॉर्ड किंवा अपलोड केल्यावरच ऑडिओ Sarvam ला पाठवला जातो.",
    translateQuestion: "प्रश्न भाषांतर करा",
    financialImpact: "आर्थिक परिणाम",
    sourceExcerpts: "मूळ उतारे",
    receiptId: "पावती ID",
    version: "आवृत्ती",
    confirmedAt: "निश्चिती वेळ",
    recheckBtn: "स्पष्टता तपासा",
    legalDisclaimer:
      "ही PAKKA? वर तयार केलेली अनौपचारिक करार नोंद आहे. हा कायदेशीररीत्या प्रमाणित करार नाही.",
  },
  bn: {
    ...EN,
    missing: "অনুপস্থিত",
    ambiguous: "অস্পষ্ট",
    needsConfirmation: "নিশ্চিত করুন",
    blindRoomBtn: "গোপন রুম",
    demoBtn: "ইন্টারেক্টিভ ডেমো",
    demoModeBadge: "সিঙ্গল-ডিভাইস ডেমো মোড",
    blindRoomBadge: "দুই-ডিভাইস গোপন রুম",
    sealedLinkBadge: "এনক্রিপ্টেড লিংক",
    runLiveAi: "লাইভ AI চালান",
    audioDisclosure: "রেকর্ড বা আপলোড করলেই কেবল অডিও Sarvam-এ পাঠানো হয়।",
    translateQuestion: "প্রশ্ন অনুবাদ করুন",
    financialImpact: "আর্থিক প্রভাব",
    sourceExcerpts: "মূল উদ্ধৃতি",
    receiptId: "রসিদ ID",
    version: "সংস্করণ",
    confirmedAt: "নিশ্চিতের সময়",
    recheckBtn: "স্পষ্টতা যাচাই করুন",
    legalDisclaimer:
      "এটি PAKKA?-তে তৈরি একটি অনানুষ্ঠানিক চুক্তির রেকর্ড। এটি আইনগতভাবে প্রত্যয়িত চুক্তি নয়।",
  },
  pa: {
    ...EN,
    missing: "ਗੈਰ-ਹਾਜ਼ਰ",
    ambiguous: "ਅਸਪਸ਼ਟ",
    needsConfirmation: "ਪੁਸ਼ਟੀ ਕਰੋ",
    blindRoomBtn: "ਗੁਪਤ ਰੂਮ",
    demoBtn: "ਇੰਟਰਐਕਟਿਵ ਡੈਮੋ",
    demoModeBadge: "ਸਿੰਗਲ-ਡਿਵਾਈਸ ਡੈਮੋ ਮੋਡ",
    blindRoomBadge: "ਦੋ-ਡਿਵਾਈਸ ਗੁਪਤ ਰੂਮ",
    runLiveAi: "ਲਾਈਵ AI ਚਲਾਓ",
    audioDisclosure: "ਰਿਕਾਰਡ ਜਾਂ ਅਪਲੋਡ ਕਰਨ 'ਤੇ ਹੀ ਆਡੀਓ Sarvam ਨੂੰ ਭੇਜਿਆ ਜਾਂਦਾ ਹੈ।",
    financialImpact: "ਵਿੱਤੀ ਪ੍ਰਭਾਵ",
    sourceExcerpts: "ਮੂਲ ਅੰਸ਼",
    receiptId: "ਰਸੀਦ ID",
    version: "ਵਰਜਨ",
    recheckBtn: "ਸਪੱਸ਼ਟਤਾ ਜਾਂਚੋ",
    legalDisclaimer:
      "ਇਹ PAKKA? 'ਤੇ ਬਣਿਆ ਗੈਰ-ਰਸਮੀ ਸਮਝੌਤਾ ਰਿਕਾਰਡ ਹੈ। ਇਹ ਕਾਨੂੰਨੀ ਤੌਰ 'ਤੇ ਪ੍ਰਮਾਣਿਤ ਇਕਰਾਰਨਾਮਾ ਨਹੀਂ ਹੈ।",
  },
  ta: {
    ...EN,
    missing: "விடுபட்டுள்ளது",
    ambiguous: "தெளிவற்றது",
    needsConfirmation: "உறுதி செய்க",
    blindRoomBtn: "ரகசிய அறை",
    demoBtn: "ஊடாடும் டெமோ",
    demoModeBadge: "ஒற்றை-சாதன டெமோ முறை",
    blindRoomBadge: "இரு-சாதன ரகசிய அறை",
    runLiveAi: "நேரடி AI இயக்கு",
    audioDisclosure: "பதிவு அல்லது பதிவேற்றும் போது மட்டுமே ஆடியோ Sarvam-க்கு அனுப்பப்படும்.",
    financialImpact: "நிதித் தாக்கம்",
    sourceExcerpts: "மூல மேற்கோள்கள்",
    receiptId: "ரசீது ID",
    version: "பதிப்பு",
    recheckBtn: "தெளிவைச் சரிபார்",
    legalDisclaimer:
      "இது PAKKA?-வில் உருவாக்கப்பட்ட முறைசாரா ஒப்பந்தப் பதிவு. இது சட்டப்படி சான்றளிக்கப்பட்ட ஒப்பந்தம் அல்ல.",
  },
  te: {
    ...EN,
    missing: "లేదు",
    ambiguous: "అస్పష్టం",
    needsConfirmation: "నిర్ధారించండి",
    blindRoomBtn: "రహస్య రూమ్",
    demoBtn: "ఇంటరాక్టివ్ డెమో",
    demoModeBadge: "సింగిల్-డివైస్ డెమో మోడ్",
    blindRoomBadge: "రెండు-డివైస్ రహస్య రూమ్",
    runLiveAi: "లైవ్ AI రన్ చేయండి",
    audioDisclosure: "రికార్డ్ లేదా అప్‌లోడ్ చేసినప్పుడు మాత్రమే ఆడియో Sarvamకు పంపబడుతుంది.",
    financialImpact: "ఆర్థిక ప్రభావం",
    sourceExcerpts: "మూల భాగాలు",
    receiptId: "రసీదు ID",
    version: "వెర్షన్",
    recheckBtn: "స్పష్టత తనిఖీ",
    legalDisclaimer:
      "ఇది PAKKA?లో సృష్టించిన అనధికారిక ఒప్పంద రికార్డు. ఇది చట్టబద్ధంగా ధృవీకరించబడిన ఒప్పందం కాదు.",
  },
  kn: {
    ...EN,
    missing: "ಇಲ್ಲ",
    ambiguous: "ಅಸ್ಪಷ್ಟ",
    needsConfirmation: "ಖಚಿತಪಡಿಸಿ",
    blindRoomBtn: "ಗೌಪ್ಯ ರೂಮ್",
    demoBtn: "ಇಂಟರಾಕ್ಟಿವ್ ಡೆಮೊ",
    demoModeBadge: "ಸಿಂಗಲ್-ಡಿವೈಸ್ ಡೆಮೊ ಮೋಡ್",
    blindRoomBadge: "ಎರಡು-ಡಿವೈಸ್ ಗೌಪ್ಯ ರೂಮ್",
    runLiveAi: "ಲೈವ್ AI ಚಲಾಯಿಸಿ",
    audioDisclosure: "ರೆಕಾರ್ಡ್ ಅಥವಾ ಅಪ್‌ಲೋಡ್ ಮಾಡಿದಾಗ ಮಾತ್ರ ಆಡಿಯೊ Sarvam ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.",
    financialImpact: "ಆರ್ಥಿಕ ಪರಿಣಾಮ",
    sourceExcerpts: "ಮೂಲ ಉದ್ಧರಣಗಳು",
    receiptId: "ರಸೀದಿ ID",
    version: "ಆವೃತ್ತಿ",
    recheckBtn: "ಸ್ಪಷ್ಟತೆ ಪರಿಶೀಲಿಸಿ",
    legalDisclaimer:
      "ಇದು PAKKA? ನಲ್ಲಿ ರಚಿಸಿದ ಅನೌಪಚಾರಿಕ ಒಪ್ಪಂದ ದಾಖಲೆ. ಇದು ಕಾನೂನುಬದ್ಧವಾಗಿ ಪ್ರಮಾಣೀಕೃತ ಒಪ್ಪಂದವಲ್ಲ.",
  },
  ml: {
    ...EN,
    missing: "ഇല്ല",
    ambiguous: "അവ്യക്തം",
    needsConfirmation: "ഉറപ്പാക്കുക",
    blindRoomBtn: "സ്വകാര്യ റൂം",
    demoBtn: "ഇന്ററാക്ടീവ് ഡെമോ",
    demoModeBadge: "സിംഗിൾ-ഡിവൈസ് ഡെമോ മോഡ്",
    blindRoomBadge: "രണ്ട്-ഡിവൈസ് സ്വകാര്യ റൂം",
    runLiveAi: "ലൈവ് AI പ്രവർത്തിപ്പിക്കുക",
    audioDisclosure: "റെക്കോർഡ് അല്ലെങ്കിൽ അപ്‌ലോഡ് ചെയ്യുമ്പോൾ മാത്രമാണ് ഓഡിയോ Sarvam-ലേക്ക് അയക്കുന്നത്.",
    financialImpact: "സാമ്പത്തിക പ്രഭാവം",
    sourceExcerpts: "മൂല ഭാഗങ്ങൾ",
    receiptId: "രസീത് ID",
    version: "പതിപ്പ്",
    recheckBtn: "വ്യക്തത പരിശോധിക്കുക",
    legalDisclaimer:
      "ഇത് PAKKA?-ൽ സൃഷ്ടിച്ച അനൗപചാരിക കരാർ രേഖയാണ്. ഇത് നിയമപരമായി സാക്ഷ്യപ്പെടുത്തിയ കരാറല്ല.",
  },
  or: {
    ...EN,
    missing: "ନାହିଁ",
    ambiguous: "ଅସ୍ପଷ୍ଟ",
    needsConfirmation: "ନିଶ୍ଚିତ କରନ୍ତୁ",
    blindRoomBtn: "ଗୋପନୀୟ ରୁମ୍",
    demoBtn: "ଇଣ୍ଟରାକ୍ଟିଭ୍ ଡେମୋ",
    demoModeBadge: "ସିଙ୍ଗଲ୍-ଡିଭାଇସ୍ ଡେମୋ ମୋଡ୍",
    blindRoomBadge: "ଦୁଇ-ଡିଭାଇସ୍ ଗୋପନୀୟ ରୁମ୍",
    runLiveAi: "ଲାଇଭ୍ AI ଚଲାନ୍ତୁ",
    audioDisclosure: "ରେକର୍ଡ କିମ୍ବା ଅପଲୋଡ୍ କଲେ ହିଁ ଅଡିଓ Sarvam କୁ ପଠାଯାଏ।",
    financialImpact: "ଆର୍ଥିକ ପ୍ରଭାବ",
    sourceExcerpts: "ମୂଳ ଅଂଶ",
    receiptId: "ରସିଦ ID",
    version: "ସଂସ୍କରଣ",
    recheckBtn: "ସ୍ପଷ୍ଟତା ଯାଞ୍ଚ କରନ୍ତୁ",
    legalDisclaimer:
      "ଏହା PAKKA? ରେ ତିଆରି ଅନୌପଚାରିକ ଚୁକ୍ତି ରେକର୍ଡ। ଏହା ଆଇନଗତ ପ୍ରମାଣିତ ଚୁକ୍ତି ନୁହେଁ।",
  },
};
