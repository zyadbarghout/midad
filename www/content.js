// Small, cited demonstration excerpts from classical works. This is NOT a full-text corpus.
// Sources were manually checked for this prototype in October 2026.
export const BOOKS = [
  {id:'bukhari', title:'صحيح البخاري', english:'Sahih al-Bukhari', author:'Imam al-Bukhari', category:'Hadith', color:'#394263', icon:'✦', description:'Foundational collection of authenticated prophetic traditions.', lessonIds:['bukhari-10']},
  {id:'muslim', title:'صحيح مسلم', english:'Sahih Muslim', author:'Imam Muslim', category:'Hadith', color:'#615873', icon:'❖', description:'Major collection of prophetic traditions organized by topic.', lessonIds:['muslim-223']},
  {id:'nawawi', title:'الأربعون النووية', english:'Forty Hadith of al-Nawawi', author:'Imam al-Nawawi', category:'Hadith', color:'#AE715F', icon:'✳', description:'A concise collection introducing major principles of Islam.', lessonIds:['nawawi-1']},
  {id:'shuja', title:'متن أبي شجاع', english:'Matn Abi Shujaʿ', author:'Abu Shujaʿ al-Isfahani', category:'Fiqh', color:'#535F89', icon:'۞', description:'An introductory manual in the Shafiʿi school of jurisprudence.', lessonIds:['shuja-1']},
  {id:'ajurrumiyya', title:'الآجرومية', english:'Al-Ajurrumiyyah', author:'Ibn Ajurrum', category:'Arabic', color:'#856A80', icon:'٭', description:'A classical gateway to Arabic grammar and reading traditional texts.', lessonIds:['ajurr-1']},
  {id:'riyad', title:'رياض الصالحين', english:'Riyad as-Salihin', author:'Imam al-Nawawi', category:'Adab', color:'#9D635B', icon:'✧', description:'Prophetic teachings on character, conduct and spiritual growth.', lessonIds:['riyad-7']},
  {id:'waraqat', title:'الورقات', english:'Al-Waraqat', author:'Imam al-Juwayni', category:'Usul al-Fiqh', color:'#465A7A', icon:'◇', description:'An introduction to legal theory. Content pending editorial review.', lessonIds:[]},
  {id:'sirah', title:'السيرة النبوية', english:'Al-Sirah al-Nabawiyyah', author:'Ibn Hisham', category:'Seerah', color:'#7C536E', icon:'☼', description:'Classical biography of the Prophet. Content pending editorial review.', lessonIds:[]},
];

export const LESSONS = [
  {
    id:'bukhari-10', bookId:'bukhari', title:'Guarding speech and actions', titleAr:'سلامة اللسان واليد', location:'Book of Belief · Hadith 10',
    source:'https://sunnah.com/bukhari:10', sourceLabel:'Sahih al-Bukhari 10',
    arabic:'المسلم من سلم المسلمون من لسانه ويده، والمهاجر من هجر ما نهى الله عنه.',
    explanation:'This narration highlights avoiding harm through one’s speech and actions. It also describes abandoning what God has forbidden as a form of migration. Study note, not a translation of the complete narration.',
    questions:[
      {id:'b10-q1', question:'According to this excerpt, what should fellow Muslims be safe from?', choices:['One’s tongue and hand','One’s travel plans','One’s possessions','One’s profession'], answer:0, explanation:'The excerpt explicitly mentions the tongue and the hand.'},
      {id:'b10-q2', question:'What is the “emigrant” described as leaving behind?', choices:['Their home in all circumstances','What Allah has forbidden','Every personal ambition','All social relationships'], answer:1, explanation:'The excerpt specifies abandoning what Allah has forbidden.'},
    ]
  },
  {
    id:'muslim-223', bookId:'muslim', title:'Purification and faith', titleAr:'الطهور شطر الإيمان', location:'Book of Purification · Hadith 223',
    source:'https://sunnah.com/muslim:223', sourceLabel:'Sahih Muslim 223',
    arabic:'الطهور شطر الإيمان، والحمد لله تملأ الميزان.',
    explanation:'A short opening excerpt from a longer hadith linking purification and praise of Allah with spiritual value. The full narration continues with prayer, charity, patience and the Qur’an.',
    questions:[
      {id:'m223-q1', question:'What is described as half of faith in the passage?', choices:['Charity','Purification','Travel','Fasting'], answer:1, explanation:'The Arabic states: الطهور شطر الإيمان.'},
      {id:'m223-q2', question:'What is described as filling the scale?', choices:['الحمد لله','سبحان الملك','الله أكبر','لا إله إلا الله'], answer:0, explanation:'The cited excerpt contains: والحمد لله تملأ الميزان.'},
    ]
  },
  {
    id:'nawawi-1', bookId:'nawawi', title:'The role of intention', titleAr:'الأعمال بالنيات', location:'Hadith 1 · Intentions',
    source:'https://sunnah.com/nawawi40/1', sourceLabel:'Forty Hadith of al-Nawawi 1',
    arabic:'إنما الأعمال بالنيات، وإنما لكل امرئ ما نوى.',
    explanation:'The opening hadith in al-Nawawi’s collection establishes intention as a central principle when evaluating deeds. This lesson displays only the beginning of the narration.',
    questions:[
      {id:'n1-q1', question:'What does the excerpt associate with deeds?', choices:['Wealth','Intention','Age','Social standing'], answer:1, explanation:'The opening words state that actions are by intentions.'},
      {id:'n1-q2', question:'What determines what a person receives according to this excerpt?', choices:['What they intended','Where they were born','How loudly they spoke','How many people saw them'], answer:0, explanation:'The excerpt explicitly says each person has what they intended.'},
    ]
  },
  {
    id:'shuja-1', bookId:'shuja', title:'Types of water for purification', titleAr:'المياه التي يجوز التطهير بها', location:'Book of Purification · Types of water',
    source:'https://www.islamarchive.cc/ketab_content/103029', sourceLabel:'Matn Abi Shujaʿ · Book of Purification',
    arabic:'المياه التي يجوز التطهير بها سبع مياه: ماء السماء وماء البحر وماء النهر وماء البئر وماء العين وماء الثلج وماء البرد.',
    explanation:'Abu Shujaʿ lists seven sources of water in an introductory Shafiʿi jurisprudence manual. This is the author’s school-specific presentation, not a comparative fatwa or a complete treatment of purification.',
    questions:[
      {id:'s1-q1', question:'How many categories of water are named in the excerpt?', choices:['Three','Five','Seven','Nine'], answer:2, explanation:'The cited passage begins by stating seven types of water.'},
      {id:'s1-q2', question:'Which of these is explicitly mentioned in the list?', choices:['Sea water','Fruit juice','Vinegar','Perfume'], answer:0, explanation:'The passage includes ماء البحر (sea water).'},
    ]
  },
  {
    id:'ajurr-1', bookId:'ajurrumiyya', title:'Types of Arabic words', titleAr:'أقسام الكلام', location:'Opening chapter · Speech',
    scan:{image:'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4d/%D8%A7%D9%84%D9%85%D9%82%D8%AF%D9%85%D8%A9_%D8%A7%D9%84%D8%A2%D8%AC%D8%B1%D9%88%D9%85%D9%8A%D8%A9_%281283_%D9%87%D9%80%29.pdf/page10-1920px-%D8%A7%D9%84%D9%85%D9%82%D8%AF%D9%85%D8%A9_%D8%A7%D9%84%D8%A2%D8%AC%D8%B1%D9%88%D9%85%D9%8A%D8%A9_%281283_%D9%87%D9%80%29.pdf.jpg',file:'https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D9%85%D9%82%D8%AF%D9%85%D8%A9_%D8%A7%D9%84%D8%A2%D8%AC%D8%B1%D9%88%D9%85%D9%8A%D8%A9_(1283_%D9%87%D9%80).pdf',page:10,pageCount:38,year:1866,pageUrl:'https://ar.wikisource.org/wiki/%D8%B5%D9%81%D8%AD%D8%A9:%D8%A7%D9%84%D9%85%D9%82%D8%AF%D9%85%D8%A9_%D8%A7%D9%84%D8%A2%D8%AC%D8%B1%D9%88%D9%85%D9%8A%D8%A9_(1283_%D9%87%D9%80).pdf/10',description:'An original printed edition digitized by NYU and hosted on Wikimedia Commons',credit:'Public-domain 1866 Al-Ajurrumiyyah · Wikimedia Commons / NYU Arabic Collections Online'},
    source:'https://ar.wikisource.org/wiki/الآجرومية_في_النحو', sourceLabel:'Al-Ajurrumiyyah · Opening',
    arabic:'الكلام هو اللفظ المركب المفيد بالوضع، وأقسامه ثلاثة: اسم وفعل وحرف جاء لمعنى.',
    explanation:'This classical introduction to Arabic grammar defines meaningful speech and identifies three grammatical classes: noun, verb and particle.',
    questions:[
      {id:'a1-q1', question:'How many major word classes are listed in the excerpt?', choices:['Two','Three','Four','Five'], answer:1, explanation:'The passage says: وأقسامه ثلاثة.'},
      {id:'a1-q2', question:'Which is NOT among the three classes listed?', choices:['اسم','فعل','حرف','فقرة'], answer:3, explanation:'The text lists only اسم، فعل، حرف.'},
    ]
  },
  {
    id:'riyad-7', bookId:'riyad', title:'Character and inner sincerity', titleAr:'القلوب والأعمال', location:'Introduction · Hadith 7',
    source:'https://sunnah.com/riyadussalihin:7', sourceLabel:'Riyad as-Salihin 7',
    arabic:'إن الله لا ينظر إلى أجسامكم، ولا إلى صوركم، ولكن ينظر إلى قلوبكم وأعمالكم.',
    explanation:'This narration emphasizes the importance of hearts and deeds rather than physical appearance. It appears in the introduction to Riyad as-Salihin and is attributed to Sahih Muslim.',
    questions:[
      {id:'r7-q1', question:'Which two things are emphasized in this narration?', choices:['Hearts and deeds','Wealth and lineage','Health and youth','Clothes and titles'], answer:0, explanation:'The passage names قلوبكم وأعمالكم (your hearts and your deeds).'},
      {id:'r7-q2', question:'What is contrasted with hearts and deeds?', choices:['Food and sleep','Bodies and appearances','Books and schools','Journeys and homes'], answer:1, explanation:'The excerpt explicitly contrasts bodies and appearances with hearts and deeds.'},
    ]
  }
];

export const getBook = id => BOOKS.find(b => b.id === id);
export const getLesson = id => LESSONS.find(l => l.id === id);
export const getQuestionsForLesson = id => getLesson(id)?.questions || [];
