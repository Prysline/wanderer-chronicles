// Names that fill variables in English sentences, as approved by the owner.
TEXT_NAMES['en']={
  // Put before a wild place or a road entrance inside a sentence. Towns take none.
  the:'the ',
  // Put between two sentences.
  gap:' ',
  // A name standing alone, or opening a line on screen, starts with a capital.
  capital:true,
  place:{
    'town-0':'Bluestone Town','town-1':'Whiteriver Port','town-2':'Redpine Village','town-3':'Grayrock City','town-4':'North Fort',
    woodland:'woodland',stream:'stream',riverbank:'riverbank',cave:'cave','cave-inner':'cave depths','abandoned-mine':'abandoned mine'
  },
  good:{food:'food',herb:'herbs',iron:'iron',fur:'fur',wood:'wood',salve:'salve',barrel:'barrels',pot:'iron pots'},
  gear:{sword:'short sword',armor:'leather armor',huntingKnife:'hunting knife',herbKnife:'herb knife',workTool:'work tool'},
  station:{forge:'forge',bench:'leather bench'},
  condition:{available:'Abundant',scarce:'Scarce',depleted:'Depleted'},
  stamp:{afar:'Far Afield',towns:'Five Towns',savings:'Savings',trust:'Trust',work:'Odd Job',duty:'Duty',victory:'Bandits Defeated',wild:'Into the Wild',find:'Discovery',month:'A Month Lived'},
  stampGoal:{
    afar:'Reach another town for the first time',towns:'Visit all five towns',savings:'Have 200 G',trust:'Complete 3 contracts',work:'Do your first odd job',
    duty:'Complete your first security or garrison duty',victory:'Defeat bandits for the first time',wild:'Enter a wild site for the first time',
    find:'Make your first discovery while exploring',month:'Survive 30 days'
  },
  attribute:{0:'Strength',1:'Agility',2:'Endurance',3:'Intellect',4:'Perception',5:'Charisma'},
  skill:{0:'Melee',1:'Defense',2:'Gathering',3:'Trade',4:'Labor'},
  goodClass:{food:'Food',herb:'Medicine',iron:'Materials',fur:'Materials',wood:'Materials',salve:'Medicine',barrel:'Household',pot:'Household'},
  goodInfo:{
    food:'A staple for everyday life on the road.',
    herb:'A common herb used to treat minor wounds.',
    iron:'Used to make and repair short swords, hunting knives, herb knives, and work tools. It can also be made into iron pots.',
    fur:'Used to make and repair leather armor.',
    wood:'Towns use wood for fuel. It can also be made into barrels and iron pots.',
    salve:'An ointment made from herbs. It heals more than herbs used on their own.',
    barrel:'A barrel for everyday use in town. Make them to sell.',
    pot:'An iron pot for everyday use in town. Rent a forge to make them for sale.'
  },
  gearInfo:{
    sword:'A simple, easy-to-carry short sword for self-defense.',
    armor:'Light leather armor that offers basic protection.',
    huntingKnife:'A knife for preparing food in the wild.',
    herbKnife:'A small knife for cutting plant roots, stems, and leaves.',
    workTool:'A basic tool for everyday work in town.'
  }
};
