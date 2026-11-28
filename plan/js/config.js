/* The identity, the hall's fixed numbers, and every word the page says, in both languages. */

/* Deep Teal, Emerald, Champagne Gold, Warm Ivory: design 2's colours, and the metal and plaster of the hall. */
export const C = {
  deep: '#08393E', deep2: '#0B4A50', deep50: '#24565E', deep10: '#8FA9AD',
  em: '#04B293', em50: '#85CEBA', em10: '#C1E6DC',
  gold: '#C9A96A', champagne: '#E3CFA4', sand: '#F5C76C',
  ivory: '#F4EFE6', ivory2: '#E9E2D4', stone: '#E6E2D3', ink: '#18383D',
  sky: '#90D2F4', lilac: '#D2C3E0',
  // The page's background around the hall: a calm slate blue-grey. The beige hall stands out on it (warm on cool), it
  // sits well with the teal panels and the gold, and it is neither green nor black (the owner turned both down).
  // The background round the hall (sky, fog, the ground's edge): a warm black, black with the faintest beige in it
  // (the owner, 2026-11-28: «أسود على بيج خفيف جدًا»; not beige, not slate).
  night: '#1B1916',
};

/* Zone carpets: design 2's colours, a little quieter on a floor than on a screen. Bahrain keeps its flag's red. */
export const ZONE = {
  school: '#0E9C82', university: '#6FB8DC', sponsor: '#D9B25E', sectors: '#B7A3CC', banks: '#6FBFA8',
  bahrain: '#B8404E', organiser: '#CFC8B4', photography: '#9C86B8', workshop: '#A9D6C9', unassigned: '#7E989C',
};
/* The colours of state, for «تلوين حسب الحالة». */
export const STATE = { available: '#04B293', booked: '#C9A96A', held: '#8FA9AD' };

export const STAND_H = 2.5;      // shell-scheme wall height
export const FASCIA_H = 0.3;     // name board
export const MODULE = 1;         // shell-scheme panel width
/* Conceptual until the hall's CAD arrives: heights the sheet does not give. */
export const HALL_WALL_H = 6.2;
export const ROOM_WALL_H = 3.6;
export const TRUSS_Y = 8.2;           // where the zone banners' cables end

/* The conference room, as structure.svg draws its outline (metres). No way crosses its seats. */
export const CONFERENCE_ROOM = { x: 16.91, y: 0, w: 40.74, h: 29.31 };
export const WORKSHOPS_X = 51.64;   // the workshop rooms' front wall, from the sheet

export const RES = 0.25;       // wayfinding grid, metres
export const CLEAR = 0.35;     // how near a walker passes a booth or a wall
export const AISLE = 1.3;      // a way keeps this far from the stands where the aisle allows it
export const TURN = 3;         // a turn costs as much as three metres
export const WALK = 1.2;       // metres a second, an unhurried visitor

/* A count's noun in Arabic after a written number: 3 to 10 take the plural, 11 to 99 the singular with tanwin, and
   the rest (1, 2, 100, 101…) the plain singular. */
const arN = (n, few, many, one) => { const r = n % 100; return r >= 3 && r <= 10 ? few : r >= 11 ? many : one; };

export const T = {
  ar: {
    title: 'مخطط المعرض', subtitle: 'IFEi 2027 · قاعة الظهران إكسبو، الخبر',
    searchHint: 'ابحث برقم الجناح أو اسم الجهة', otherLang: 'EN',
    fullscreen: 'ملء الشاشة', panel: 'لوحة المخطط',
    booths: 'جناح', available: 'متاح', booked: 'محجوز', held: 'مخصص',
    zones: 'المناطق', states: 'الحالة', view: 'العرض', colourBy: 'التلوين', byZone: 'المناطق', byState: 'الحالة',
    standsAs: 'الأجنحة', equipped: 'مجهّزة', spaceOnly: 'مساحة فقط', concept: 'عناصر تصورية', quality: 'الجودة',
    qAuto: 'تلقائي', qHigh: 'عالية', qMedium: 'متوسطة', qLow: 'منخفضة',
    conceptNote: 'البانرات والمنصة والكراسي وتجهيز الأجنحة عناصر توضيحية لحين اعتماد ملف CAD.',
    zoomIn: 'تقريب', zoomOut: 'تبعيد', turnLeft: 'لفّ يسارًا', turnRight: 'لفّ يمينًا', fit: 'القاعة كاملة',
    hint: 'اضغط على أي جناح · اسحب لتحريك المخطط · الزر الأيمن للّف',
    hintTouch: 'اضغط على أي جناح · إصبع للتحريك · إصبعان للتكبير واللف',
    close: 'إغلاق', backToPage: 'رجوع للصفحة',
    finder: 'اقترح لي جناح', finderLead: 'اختر ما يناسبك، ونضيء لك الأجنحة المتاحة المطابقة على المخطط.', budget: 'الميزانية قبل الضريبة',
    zone: 'المنطقة', sortBy: 'الترتيب', sortPrice: 'الأقل سعرًا', sortDoor: 'الأقرب لباب', finderReset: 'مسح الاختيارات',
    anyBudget: 'أي ميزانية', anyArea: 'أي مساحة', anyZone: 'أي منطقة', upTo: 'حتى', fromDoor: 'من الباب', nFree: (n) => `${n} متاح`,
    found: (n) => (n === 1 ? 'جناح واحد متاح يناسبك' : n === 2 ? 'جناحان متاحان يناسبانك' : n <= 10 ? `${n} أجنحة متاحة تناسبك` : `${n} جناحًا متاحًا يناسبك`),
    foundNone: 'لا يوجد جناح متاح بهذه الاختيارات؛ جرّب ميزانية أو مساحة أو منطقة أخرى.',
    foundMore: (n) => `و${n} غيرها مضاءة على المخطط`,
    tour: 'جولة في المعرض', tourOpen: 'المعرض كاملًا', tourClose: 'اختر جناحك',
    tourOpenLine: (n, z) => `${arN(n, 'أجنحة', 'جناحًا', 'جناح')} في ${z} ${arN(z, 'مناطق', 'منطقة', 'منطقة')}`,
    tourFree: (n, of) => `${arN(n, 'أجنحة متاحة', 'جناحًا متاحًا', 'جناح متاح')} من ${of}`,
    tourNone: 'لا جناح متاحًا فيها الآن',
    tourCloseLine: (n, of) => `${arN(n, 'أجنحة متاحة', 'جناحًا متاحًا', 'جناح متاح')} الآن من ${of}`,
    tourPause: 'إيقاف مؤقت', tourPlay: 'متابعة', tourPrev: 'السابق', tourNext: 'التالي', tourEnd: 'إنهاء الجولة', tourAgain: 'أعد الجولة',
    tryLogo: 'جرّب شعارك على الجناح', logoHere: 'ضع شعارك على هذا الجناح', logoShot: 'حمّل صورة الجناح', logoChange: 'غيّر الشعار',
    logoRemove: 'إزالة', logoNote: 'يبقى الشعار على جهازك، ولا يُرفع إلى أي مكان.', booth: 'جناح', area: 'المساحة', price: 'السعر قبل الضريبة', power: 'الكهرباء', wifi: 'الإنترنت',
    yes: 'متوفرة', no: 'غير متوفرة', type: 'الموقع',
    types: { inline: 'جناح صف', corner: 'جناح زاوية', peninsula: 'شبه جزيرة', island: 'جزيرة' },
    openSides: (n) => (n === 1 ? 'مفتوح من جهة واحدة' : n === 2 ? 'مفتوح من جهتين' : `مفتوح من ${n} جهات`), priceShort: 'قبل الضريبة', neighbours: 'جيرانك',
    wayIn: 'طريقك إلى الجناح', from: 'من', nearest: 'أقرب باب',
    doorExhibition: 'مدخل المعرض', doorConference: 'بوابة المؤتمر',
    book: 'احجز هذا الجناح', share: 'نسخ رابط الجناح', copied: 'تم نسخ الرابط', shareNative: 'مشاركة الجناح',
    sqm: 'م²', metre: 'م', general: 'منطقة عامة', conferenceHall: 'قاعة المؤتمر', workshops: 'ورش العمل',
    views: 'مناظر جاهزة', viewWhole: 'القاعة كاملة', viewEntrance: 'مدخل المعرض', viewGate: 'بوابة المؤتمر',
    boothList: 'قائمة الأجنحة',
    notOffered: 'غير معروض للحجز',
    heldFor: { sponsor: 'مخصص للرعاة', organiser: 'مخصص للجهة المنظِّمة', conference: 'مخصص لراعي المؤتمر' },
    walk: (m, door, time) => `<b>${m}</b> م من ${door} · ${time}`,
    time: (sec) => (sec < 60 ? 'أقل من دقيقة مشيًا' : (() => {
      const n = Math.round(sec / 60);
      return n === 1 ? 'حوالي دقيقة مشيًا' : n === 2 ? 'حوالي دقيقتين مشيًا' : `حوالي ${n} دقائق مشيًا`;
    })()),
    noRoute: 'لا يظهر ممر مفتوح إلى هذا الجناح على المخطط.',
    none: 'لا نتائج', noWebGL: 'هذا الجهاز لا يعرض الرسم المجسّم.',
    foot: (rev, label, when) => `المخطط المعتمد · الإصدار ${rev} «${label}» · الحالة كما على الموقع ${when}`,
  },
  en: {
    title: 'Exhibition plan', subtitle: 'IFEi 2027 · Dhahran Expo hall, Al Khobar',
    searchHint: 'Search a booth number or an organisation', otherLang: 'ع',
    fullscreen: 'Full screen', panel: 'Plan panel',
    booths: 'booths', available: 'Available', booked: 'Booked', held: 'Reserved',
    zones: 'Zones', states: 'Status', view: 'View', colourBy: 'Colour', byZone: 'Zones', byState: 'Status',
    standsAs: 'Booths', equipped: 'Equipped', spaceOnly: 'Space only', concept: 'Concept elements', quality: 'Quality',
    qAuto: 'Auto', qHigh: 'High', qMedium: 'Medium', qLow: 'Low',
    conceptNote: 'Banners, stage, seats and booth fittings are illustrative until the hall’s CAD is approved.',
    zoomIn: 'Closer', zoomOut: 'Farther', turnLeft: 'Turn left', turnRight: 'Turn right', fit: 'Whole hall',
    hint: 'Press any booth · drag to move the plan · right button to turn',
    hintTouch: 'Tap any booth · one finger moves · two zoom and turn',
    close: 'Close', backToPage: 'Back to the page',
    finder: 'Find me a booth', finderLead: 'Choose what suits you, and the available booths that match light up on the plan.', budget: 'Budget before VAT',
    zone: 'Zone', sortBy: 'Order', sortPrice: 'Lowest price', sortDoor: 'Nearest a door', finderReset: 'Clear the choices',
    anyBudget: 'Any budget', anyArea: 'Any size', anyZone: 'Any zone', upTo: 'Up to', fromDoor: 'from the door', nFree: (n) => `${n} available`,
    found: (n) => (n === 1 ? 'One available booth fits' : `${n} available booths fit`),
    foundNone: 'No available booth fits these choices; try another budget, size or zone.',
    foundMore: (n) => `and ${n} more, lit on the plan`,
    tour: 'Tour the exhibition', tourOpen: 'The whole exhibition', tourClose: 'Choose your booth',
    tourOpenLine: (n, z) => `${n === 1 ? 'booth' : 'booths'} in ${z} ${z === 1 ? 'zone' : 'zones'}`,
    tourFree: (n, of) => `${n === 1 ? 'booth' : 'booths'} available, of ${of}`,
    tourNone: 'No booth available here now',
    tourCloseLine: (n, of) => `${n === 1 ? 'booth' : 'booths'} available now, of ${of}`,
    tourPause: 'Pause', tourPlay: 'Continue', tourPrev: 'Previous', tourNext: 'Next', tourEnd: 'End the tour', tourAgain: 'Tour again',
    tryLogo: 'Try your logo on this booth', logoHere: 'Put your logo on this booth', logoShot: 'Download the picture', logoChange: 'Change logo',
    logoRemove: 'Remove', logoNote: 'Your logo stays on your device; it is not uploaded anywhere.', booth: 'Booth', area: 'Area', price: 'Price before VAT', power: 'Electricity', wifi: 'Internet',
    yes: 'Included', no: 'Not included', type: 'Position',
    types: { inline: 'Inline', corner: 'Corner', peninsula: 'Peninsula', island: 'Island' },
    openSides: (n) => (n === 1 ? 'open on one side' : `open on ${n} sides`), priceShort: 'before VAT', neighbours: 'Your neighbours',
    wayIn: 'Your way to the booth', from: 'From', nearest: 'Nearest door',
    doorExhibition: 'Exhibition entrance', doorConference: 'Conference gate',
    book: 'Book this booth', share: 'Copy the booth’s link', copied: 'Link copied', shareNative: 'Share this booth',
    sqm: 'm²', metre: 'm', general: 'General area', conferenceHall: 'Conference hall', workshops: 'Workshops',
    views: 'Views', viewWhole: 'Whole hall', viewEntrance: 'Exhibition entrance', viewGate: 'Conference gate',
    boothList: 'All booths',
    notOffered: 'Not offered',
    heldFor: { sponsor: 'Reserved for sponsors', organiser: 'Reserved for the organiser', conference: 'Reserved for the conference sponsor' },
    walk: (m, door, time) => `<b>${m}</b> m from the ${door.toLowerCase()} · ${time}`,
    time: (sec) => (sec < 60 ? 'Under a minute on foot' : `About ${Math.round(sec / 60)} min on foot`),
    noRoute: 'No open aisle reaches this booth on the plan.',
    none: 'No results', noWebGL: 'This device cannot show the 3D plan.',
    foot: (rev, label, when) => `Approved plan · revision ${rev} «${label}» · status as on the site ${when}`,
  },
};
