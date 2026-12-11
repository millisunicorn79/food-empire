export const bay = {
  id:'R02', name:'Мятная бухта', world:1, startingCoins:12, maxLevel:50,
  milestones:[10,25,50], goals:{orders:125,revenue:9000,reserve:200,reward:380},
  modules:[
    { title:'Мятная витрина', subtitle:'Мятное мороженое', color:0x96d5b9, recipe:'r02-mint-scoop', group:0, unlock:0, orders:0, icon:'/mint-scoop.svg', steps:['Охлаждение','Порционирование','Подача'] },
    { title:'Вафельница', subtitle:'Вафельный рожок', color:0xe9b678, recipe:'r02-waffle', group:1, unlock:75, orders:8, icon:'/waffle.svg', steps:['Замес','Выпекание','Сворачивание'] },
    { title:'Холодная линия', subtitle:'Мятное мороженое', color:0x92c9ce, recipe:'r02-mint-scoop', group:0, unlock:290, orders:24, icon:'/mint-scoop.svg', steps:['Охлаждение','Порционирование','Подача'] },
  ],
  perks:[
    {title:'Вторая стойка',detail:'Открывает отдельную позицию выдачи',cost:36,stations:1},
    {title:'Смена у витрины',detail:'+1 повар',cost:90,stations:1},
    {title:'Холодная витрина',detail:'Мороженое готовится быстрее на 22%',cost:125,stations:2},
    {title:'Горячие формы',detail:'Рожки готовятся быстрее на 22%',cost:170,stations:2},
    {title:'Мятная порция',detail:'Цена мороженого выше на 18%',cost:245,stations:2},
    {title:'Хрустящая вафля',detail:'Цена рожка выше на 18%',cost:330,stations:2},
    {title:'Быстрая смена',detail:'Персонал движется быстрее на 16%',cost:425,stations:2},
    {title:'Ещё один повар',detail:'+1 повар',cost:590,stations:3},
    {title:'Темп бухты',detail:'Интервал между гостями меньше на 18%',cost:760,stations:3},
    {title:'Поток партий',detail:'Оба продукта готовятся быстрее на 15%',cost:1000,stations:3},
  ],
} as const
