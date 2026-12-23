import { SERVICE_PRICES } from '../utils/bookingValidation';

export interface DetailingService {
  id: string;
  number: string;
  title: string;
  description: string;
  includes: string[];
  priceEur: number;
  image: string;
  imageAlt: string;
}

export const STUDIO_PHONE_DISPLAY = '0911 638 221';
export const STUDIO_PHONE_HREF = 'tel:+421911638221';
export const STUDIO_ADDRESS = 'Podzámčok 206';

export const DETAILING_SERVICES: DetailingService[] = [
  {
    id: 'cabin-detailing',
    number: '01',
    title: 'Detailné čistenie interiéru a dezinfekcia',
    description:
      'Šetrné čistenie palubnej dosky, výduchov, tlačidiel, stredovej konzoly a dverových výplní s obnovením prirodzeného matného vzhľadu.',
    includes: [
      'Presné čistenie štrbín, výduchov klimatizácie a ovládacích prvkov',
      'Ošetrenie vnútorných plastov bez mastného lesku',
      'Dezinfekcia kabíny, čistenie vnútorných okien a rámov dverí',
    ],
    priceEur: SERVICE_PRICES['cabin-detailing'],
    image: '/src/assets/images/interior_steam_cleaning_1797968448102.jpg',
    imageAlt: 'Detailer jemne čistí výduchy palubnej dosky a alcantaru štetcom v tmavej kabíne',
  },
  {
    id: 'textile-deep-clean',
    number: '02',
    title: 'Hĺbkové tepovanie a čistenie textílií',
    description:
      'Extrakčné a parné čistenie látkových sedadiel, kobercov, čalúnenia dverí a batožinového priestoru pre čisté a svieže vlákna.',
    includes: [
      'Dôkladné povysávanie vrátane ťažko dostupných miest',
      'Tepovanie sedadiel, koberčekov a podlahových kobercov',
      'Odstránenie škvŕn, zápachu a šetrné dosušenie interiéru',
    ],
    priceEur: SERVICE_PRICES['textile-deep-clean'],
    image: '/src/assets/images/interior_upholstery_care_1797968447958.jpg',
    imageAlt: 'Čerstvo vytepované matné látkové a alcantarové sedadlo vozidla',
  },
  {
    id: 'leather-care',
    number: '03',
    title: 'Čistenie a impregnácia kože',
    description:
      'Hĺbkové čistenie hladkej aj perforovanej kože a alcantary s následnou výživou, ktorá zanecháva originálny matný a hebký povrch.',
    includes: [
      'Jemné odstránenie mastnoty a nečistôt z pórov kože',
      'Čistenie volantu, radiacej páky a lakťových opierok',
      'Ochranná impregnácia proti vysychaniu a oderu',
    ],
    priceEur: SERVICE_PRICES['leather-care'],
    image: '/src/assets/images/service_interior_leather_1797967944686.jpg',
    imageAlt: 'Vyčistený matný kožený interiér a volant s alcantarou po detailingu',
  },
];

export const HERO_IMAGE = {
  src: '/src/assets/images/hero_interior_detailing_1797968447864.jpg',
  alt: 'Vyčistený tmavý interiér osobného vozidla s matnými koženými sedadlami v štúdiu',
};
