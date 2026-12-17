export const DAILY_CHALLENGE_QUESTION_COUNT = 5;

const DAY_IN_MILLISECONDS = 86_400_000;

const challengeQuestionBank = [
  {
    category: 'Science',
    question: 'Which gas makes up most of Earth’s atmosphere?',
    options: ['Oxygen', 'Nitrogen', 'Carbon dioxide'],
    answer: 1,
    note: 'Nitrogen makes up about 78% of Earth’s atmosphere.',
  },
  {
    category: 'Geography',
    question: 'What is the largest ocean on Earth?',
    options: ['Atlantic Ocean', 'Indian Ocean', 'Pacific Ocean'],
    answer: 2,
    note: 'The Pacific Ocean covers more area than all land on Earth combined.',
  },
  {
    category: 'History',
    question: 'Which ancient civilization built Machu Picchu?',
    options: ['The Inca', 'The Maya', 'The Roman Empire'],
    answer: 0,
    note: 'The Inca built Machu Picchu in the Andes Mountains in the 15th century.',
  },
  {
    category: 'Technology',
    question: 'What does CPU stand for?',
    options: ['Central Processing Unit', 'Computer Personal Utility', 'Core Program User'],
    answer: 0,
    note: 'The central processing unit executes instructions and processes data.',
  },
  {
    category: 'Language',
    question: 'Which word is closest in meaning to “concise”?',
    options: ['Detailed', 'Brief', 'Uncertain'],
    answer: 1,
    note: 'Concise writing communicates clearly using few words.',
  },
  {
    category: 'Biology',
    question: 'What process do plants use to make sugar using sunlight?',
    options: ['Fermentation', 'Photosynthesis', 'Digestion'],
    answer: 1,
    note: 'During photosynthesis, plants use light energy to make sugars from water and carbon dioxide.',
  },
  {
    category: 'Chemistry',
    question: 'What is the chemical formula for water?',
    options: ['CO₂', 'H₂O', 'O₂'],
    answer: 1,
    note: 'A water molecule contains two hydrogen atoms and one oxygen atom.',
  },
  {
    category: 'Mathematics',
    question: 'Which number is prime?',
    options: ['21', '17', '27'],
    answer: 1,
    note: 'A prime number has exactly two positive factors: one and itself.',
  },
  {
    category: 'Geography',
    question: 'Which two halves of Earth are divided by the Equator?',
    options: ['Eastern and Western', 'Land and ocean', 'Northern and Southern'],
    answer: 2,
    note: 'The Equator circles Earth halfway between the North and South Poles.',
  },
  {
    category: 'Physics',
    question: 'Which can travel through the vacuum of space?',
    options: ['Sound', 'Light', 'Water waves'],
    answer: 1,
    note: 'Light can travel through a vacuum, while sound needs a medium such as air or water.',
  },
  {
    category: 'History',
    question: 'Who was the first person to walk on the Moon?',
    options: ['Yuri Gagarin', 'Neil Armstrong', 'Buzz Aldrin'],
    answer: 1,
    note: 'Neil Armstrong stepped onto the Moon during the Apollo 11 mission in 1969.',
  },
  {
    category: 'Earth Science',
    question: 'In which layer of Earth’s atmosphere is the ozone layer mainly found?',
    options: ['Troposphere', 'Stratosphere', 'Mesosphere'],
    answer: 1,
    note: 'Most atmospheric ozone is concentrated in the stratosphere.',
  },
  {
    category: 'Technology',
    question: 'Which digits are used in the binary number system?',
    options: ['1 and 2', '0 and 1', '0 through 9'],
    answer: 1,
    note: 'Binary represents values using only two digits: zero and one.',
  },
  {
    category: 'Literature',
    question: 'Who wrote the play Hamlet?',
    options: ['Charles Dickens', 'William Shakespeare', 'Jane Austen'],
    answer: 1,
    note: 'Hamlet is one of William Shakespeare’s best-known tragedies.',
  },
  {
    category: 'Biology',
    question: 'About how many bones are in an average adult human skeleton?',
    options: ['106', '206', '306'],
    answer: 1,
    note: 'Most adults have 206 bones, though small natural variations occur.',
  },
  {
    category: 'Geography',
    question: 'Which mountain is highest above sea level?',
    options: ['K2', 'Mount Everest', 'Mount Kilimanjaro'],
    answer: 1,
    note: 'Mount Everest has the highest summit above mean sea level.',
  },
  {
    category: 'Mathematics',
    question: 'What is 8 × 7?',
    options: ['54', '56', '64'],
    answer: 1,
    note: 'Eight groups of seven make 56.',
  },
  {
    category: 'Biology',
    question: 'Which animal is a mammal, not a fish?',
    options: ['Dolphin', 'Tuna', 'Shark'],
    answer: 0,
    note: 'Dolphins breathe air, are warm-blooded, and nurse their young with milk.',
  },
  {
    category: 'Chemistry',
    question: 'At 25°C, what pH value is neutral?',
    options: ['0', '7', '14'],
    answer: 1,
    note: 'At 25°C, a neutral aqueous solution has a pH of 7.',
  },
  {
    category: 'Astronomy',
    question: 'Which planet is especially well known for its prominent rings?',
    options: ['Venus', 'Saturn', 'Mars'],
    answer: 1,
    note: 'All four giant planets have rings, but Saturn’s are especially bright and prominent.',
  },
  {
    category: 'Nature',
    question: 'What is the transfer of pollen between flowers called?',
    options: ['Germination', 'Pollination', 'Evaporation'],
    answer: 1,
    note: 'Pollination moves pollen to the part of a flower where fertilization can begin.',
  },
  {
    category: 'History',
    question: 'What number does the Roman numeral X represent?',
    options: ['5', '10', '50'],
    answer: 1,
    note: 'In Roman numerals, X represents ten.',
  },
  {
    category: 'Language',
    question: 'What is the standard plural form of “analysis”?',
    options: ['Analysises', 'Analyses', 'Analysis'],
    answer: 1,
    note: '“Analysis” changes to “analyses” in the plural.',
  },
  {
    category: 'Mathematics',
    question: 'What is the sum of the interior angles of a triangle in Euclidean geometry?',
    options: ['90°', '180°', '360°'],
    answer: 1,
    note: 'The three interior angles of a triangle add up to 180° on a flat plane.',
  },
  {
    category: 'Biology',
    question: 'Which protein in red blood cells carries oxygen?',
    options: ['Insulin', 'Hemoglobin', 'Keratin'],
    answer: 1,
    note: 'Hemoglobin binds oxygen in the lungs and helps carry it through the body.',
  },
  {
    category: 'Philippines',
    question: 'What is the capital city of the Philippines?',
    options: ['Cebu City', 'Manila', 'Davao City'],
    answer: 1,
    note: 'Manila is the capital city of the Philippines.',
  },
  {
    category: 'Art',
    question: 'When mixing blue and yellow paint, which color is commonly produced?',
    options: ['Purple', 'Green', 'Orange'],
    answer: 1,
    note: 'In traditional paint mixing, blue and yellow pigments make green.',
  },
  {
    category: 'Science',
    question: 'Which instrument measures air temperature?',
    options: ['Barometer', 'Thermometer', 'Compass'],
    answer: 1,
    note: 'A thermometer measures temperature.',
  },
  {
    category: 'Astronomy',
    question: 'About how long does Earth take to orbit the Sun once?',
    options: ['24 hours', '30 days', '365 days'],
    answer: 2,
    note: 'One orbit takes about 365¼ days, which is why leap years are used.',
  },
  {
    category: 'Biology',
    question: 'Which organ pumps blood around the human body?',
    options: ['Lungs', 'Heart', 'Kidneys'],
    answer: 1,
    note: 'The heart’s contractions move blood through the circulatory system.',
  },
  {
    category: 'Physics',
    question: 'What force pulls objects toward Earth?',
    options: ['Friction', 'Gravity', 'Magnetism'],
    answer: 1,
    note: 'Gravity attracts objects with mass toward Earth’s center.',
  },
  {
    category: 'Nature',
    question: 'How many legs does a spider have?',
    options: ['6', '8', '10'],
    answer: 1,
    note: 'Spiders are arachnids and have eight legs.',
  },
  {
    category: 'Technology',
    question: 'What does a URL identify?',
    options: ['The address of a web resource', 'A computer’s memory size', 'A type of software update'],
    answer: 0,
    note: 'A URL, or Uniform Resource Locator, is the address used to locate a resource online.',
  },
  {
    category: 'Language',
    question: 'Which punctuation mark usually ends a direct question?',
    options: ['Period', 'Comma', 'Question mark'],
    answer: 2,
    note: 'A question mark is placed at the end of a direct question.',
  },
  {
    category: 'Philippines',
    question: 'What is the national language of the Philippines?',
    options: ['Cebuano', 'English', 'Filipino'],
    answer: 2,
    note: 'Filipino is the national language; Filipino and English are the official languages.',
  },
  {
    category: 'Geography',
    question: 'On which continent is the Amazon rainforest primarily located?',
    options: ['South America', 'Africa', 'Asia'],
    answer: 0,
    note: 'The Amazon rainforest spans several countries in northern South America.',
  },
  {
    category: 'Ecology',
    question: 'What is the main energy source for most ecosystems on Earth?',
    options: ['The Moon', 'The Sun', 'Earth’s core'],
    answer: 1,
    note: 'Sunlight powers photosynthesis and supports most food webs.',
  },
  {
    category: 'Music',
    question: 'How many strings does a standard violin have?',
    options: ['3', '4', '6'],
    answer: 1,
    note: 'A standard violin has four strings, tuned in fifths.',
  },
  {
    category: 'Astronomy',
    question: 'What is the largest planet in our solar system?',
    options: ['Saturn', 'Jupiter', 'Neptune'],
    answer: 1,
    note: 'Jupiter is the largest planet in the solar system by both mass and diameter.',
  },
  {
    category: 'Earth Science',
    question: 'Which instrument measures atmospheric pressure?',
    options: ['Hygrometer', 'Barometer', 'Thermometer'],
    answer: 1,
    note: 'A barometer measures air pressure.',
  },
  {
    category: 'Geography',
    question: 'On which continent is the Sahara Desert?',
    options: ['Asia', 'Africa', 'Australia'],
    answer: 1,
    note: 'The Sahara stretches across much of northern Africa.',
  },
  {
    category: 'Biology',
    question: 'Which part of a plant mainly absorbs water and minerals from soil?',
    options: ['Flowers', 'Roots', 'Leaves'],
    answer: 1,
    note: 'Roots anchor plants and absorb water and mineral nutrients from the soil.',
  },
  {
    category: 'Technology',
    question: 'What is HTML mainly used for?',
    options: ['Structuring content on web pages', 'Measuring internet speed', 'Editing photographs'],
    answer: 0,
    note: 'HTML provides the markup structure for content on web pages.',
  },
  {
    category: 'History',
    question: 'In what year did Apollo 11 make the first crewed Moon landing?',
    options: ['1959', '1969', '1979'],
    answer: 1,
    note: 'Apollo 11 landed on the Moon on July 20, 1969.',
  },
  {
    category: 'Biology',
    question: 'How many hearts does an octopus have?',
    options: ['1', '2', '3'],
    answer: 2,
    note: 'An octopus has three hearts: two pump blood to the gills and one to the body.',
  },
  {
    category: 'Mathematics',
    question: 'How many equal sides does a square have?',
    options: ['2', '3', '4'],
    answer: 2,
    note: 'A square has four equal sides and four right angles.',
  },
  {
    category: 'Science',
    question: 'Which chemical element has the symbol O?',
    options: ['Gold', 'Oxygen', 'Osmium'],
    answer: 1,
    note: 'The chemical symbol O stands for oxygen.',
  },
];

// Use the local calendar date so today's questions stay stable across refreshes.
function getLocalDayNumber(date) {
  const localMidnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor(localMidnight / DAY_IN_MILLISECONDS);
}

function createSeededRandom(dayNumber) {
  let state = ((dayNumber % 2_147_483_646) + 2_147_483_646) % 2_147_483_646 + 1;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return (state - 1) / 2_147_483_646;
  };
}

export function getDailyChallengeQuestions(date = new Date()) {
  const random = createSeededRandom(getLocalDayNumber(date));
  const questions = challengeQuestionBank.slice();

  for (let index = questions.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [questions[index], questions[swapIndex]] = [questions[swapIndex], questions[index]];
  }

  return questions.slice(0, DAILY_CHALLENGE_QUESTION_COUNT);
}
