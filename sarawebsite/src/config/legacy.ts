/**
 * Our Legacy page (/about): all wording, years and photos.
 *
 * Photos are in public/images/our-legacy. To change one, replace the file and keep its name.
 * Best sizes: timeline and hero photos 1800 x 960, portraits 960 x 1200 (WebP).
 */
const IMG = '/images/our-legacy';

export type Milestone = { year: string; title: string; text: string; image?: string; alt?: string };

export const legacy = {
  title: 'Our Legacy',
  seoTitle: 'Our Legacy: Jewellers in Vadodara Since 1927',
  seoDescription:
    'How SARA Gandevikar Jewellers grew from one small shop in Vadodara in 1927 to showrooms across the city, and the customers whose trust made it possible.',

  hero: {
    headline: 'One small shop in 1927. A city’s trust ever since.',
    text: 'We are on our way to 100 years in Vadodara, 1927 to 2027. Every one of those years was made possible by customers who believed in us.',
    then: { image: `${IMG}/hero-then.webp`, alt: 'Our founder making jewellery by hand at his workbench', caption: 'Our founder’s workspace, 1940' },
    now: { image: `${IMG}/hero-now.webp`, alt: 'SARA Gandevikar Jewellers showroom at Dandia Bazar', caption: 'Dandia Bazar showroom today' },
  },

  journey: {
    title: 'A Legacy Through Generations',
    subtitle: '100 Years of Trust & Timeless Elegance',
    text: 'Celebrating a century of craftsmanship, tradition and cherished relationships since 1927.',
    /** Newest first, shown in this order. A step without an image shows as text only. */
    milestones: [
      {
        year: '2027',
        title: 'Race Course, and 100 years',
        text: 'Our legacy extends to the western side of Vadodara with a new Race Course showroom, in the year we complete a century.',
        // The same photo as the Race Course showroom in the footer
        image: '/images/showrooms/race-course.webp',
        alt: 'The new Race Course showroom building',
      },
      {
        year: '2024',
        title: 'SARA Art & Cultural Center',
        text: 'We open a center at Dandia Bazar dedicated to preserving, exploring and celebrating art and culture.',
        image: `${IMG}/timeline-2024.webp`,
        alt: 'Inauguration of the SARA Art & Cultural Center',
      },
      {
        year: '2022',
        title: 'The Heritage Floor',
        text: 'A floor specially curated for bridal jewellery, where families can choose together in comfort.',
        image: `${IMG}/timeline-2022.webp`,
        alt: 'The Heritage Floor for bridal jewellery',
      },
      {
        year: '2019',
        title: 'Waghodia Road',
        text: 'A new showroom brings us closer to customers on the other side of the city.',
        image: `${IMG}/timeline-2019.webp`,
        alt: 'Opening of the Waghodia Road showroom',
      },
      {
        year: '2013',
        title: 'Giving back',
        text: 'The Delight & Divine Charitable Trust is established to give back to society.',
      },
      {
        year: '2011',
        title: 'Dandia Bazar grows',
        text: 'We expand our iconic Dandia Bazar showroom to welcome more customers.',
        image: `${IMG}/timeline-2011.webp`,
        alt: 'The expanded Dandia Bazar showroom',
      },
      {
        year: '2010',
        title: 'A home for silver',
        text: 'We establish Gujarat’s largest silver emporium.',
        image: `${IMG}/timeline-2010.webp`,
        alt: 'SARA Gandevikar Jewellers silver showroom',
      },
      {
        year: '1987',
        title: 'Our iconic shop at Dandia Bazar',
        text: 'The shop that generations of Vadodara families know us by takes shape.',
        image: `${IMG}/timeline-1987.webp`,
        alt: 'Gandevikar Jewellers shop at Dandia Bazar in 1987',
      },
      {
        year: '1984',
        title: 'A golden journey begins',
        text: 'Gandevikar Jewellers steps into a new chapter.',
        image: `${IMG}/timeline-1984.webp`,
        alt: 'Gandevikar Jewellers shop front in 1984',
      },
      {
        year: '1940',
        title: 'Made by his own hands',
        text: 'Our founder handcrafts jewellery in his own workspace.',
        image: `${IMG}/timeline-1940.webp`,
        alt: 'Our founder handcrafting jewellery in his workspace',
      },
      {
        year: '1927',
        title: 'The beginning',
        text: 'Late Shri Laxmanrao Gandevikar founds Gandevikar Jewellers as a small shop, built on trust.',
      },
    ] as Milestone[],
  },

  gratitude: {
    title: 'To our customers, thank you',
    paragraphs: [
      'You trusted us with the jewellery for your weddings, your festivals and your children’s first steps into new lives. Many of you came because your parents came, and you have since brought your own children.',
      'We did not reach this point alone. Every showroom we opened and every year we completed rests on your trust, your patience and your support.',
      'Your satisfaction has always been our real measure of success. As we approach 100 years, our promise is simple: to keep earning the trust you have already given us.',
    ],
    signature: 'The Gandevikar family',
  },

  family: {
    title: 'Three generations, one promise',
    people: [
      {
        name: 'Late Shri Laxmanrao Gandevikar',
        role: 'Founder',
        text: 'He opened the first shop in 1927 and set the standard we still work by: honest dealing with every customer.',
        image: `${IMG}/founder.webp`,
      },
      {
        name: 'Sunil L. Gandevikar',
        role: 'Director, second generation',
        text: 'He joined the family business at the age of 20 and led its growth across Vadodara.',
        image: `${IMG}/sunil-gandevikar.webp`,
      },
      {
        name: 'Rushikesh S. Gandevikar',
        role: 'Director, third generation',
        text: 'He carries the family’s values into the next chapter of the business.',
        image: `${IMG}/rushikesh-gandevikar.webp`,
      },
      {
        name: 'Ramanand S. Gandevikar',
        role: 'Director, third generation',
        text: 'Together with his brother, he leads the business towards its 100th year.',
        image: `${IMG}/ramanand-gandevikar.webp`,
      },
    ],
  },

  promises: {
    title: 'What you can expect from us',
    items: [
      { title: 'Purity you can check', text: 'Our gold jewellery is BIS hallmarked, so you can verify what you buy.' },
      { title: 'Honest dealing', text: 'We explain the weight, purity and charges before you decide.' },
      { title: 'Time and attention', text: 'Our team helps you choose at your own pace, for a wedding or for every day.' },
      { title: 'Care after you buy', text: 'We stay with you for exchange, repair and advice long after the first visit.' },
    ],
  },

  givingBack: {
    title: 'Sharing what we have received',
    text: 'Your support also reaches people beyond our showrooms, through the Delight & Divine Charitable Trust, the social initiative of SARA Gandevikar Jewellers.',
    link: { name: 'Visit the trust’s website', href: 'https://www.delightanddivine.in/about' },
    items: [
      { title: 'Education', text: 'In 2026, SARA Scholarship Awards worth over ₹55 lakh went to 1,100 students.' },
      { title: 'Blood donation', text: 'Our first camp with the Red Cross Society in 2019 collected over 100 units. Camps also support Thalassemia patients.' },
      { title: 'Art and culture', text: 'The SARA Art & Cultural Center gives emerging artists in Vadodara a place to grow.' },
    ],
  },

  visit: { title: 'Be part of our 100th year', text: 'Visit a showroom, meet our team and see our jewellery in person.' },
};
