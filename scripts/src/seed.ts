import { db, artistsTable, albumsTable, songsTable, playlistsTable, playlistSongsTable } from "@workspace/db";

const artists = [
  { name: "The Weeknd", avatarUrl: "https://picsum.photos/seed/weeknd/300/300", bio: "Abel Makkonen Tesfaye, known professionally as The Weeknd, is a Canadian singer, songwriter, and record producer.", monthlyListeners: 89000000 },
  { name: "Billie Eilish", avatarUrl: "https://picsum.photos/seed/billie/300/300", bio: "Billie Eilish Pirate Baird O'Connell is an American singer and songwriter.", monthlyListeners: 72000000 },
  { name: "Drake", avatarUrl: "https://picsum.photos/seed/drake/300/300", bio: "Aubrey Drake Graham is a Canadian rapper, singer, and actor.", monthlyListeners: 78000000 },
  { name: "Taylor Swift", avatarUrl: "https://picsum.photos/seed/taylor/300/300", bio: "Taylor Alison Swift is an American singer-songwriter.", monthlyListeners: 95000000 },
  { name: "Dua Lipa", avatarUrl: "https://picsum.photos/seed/dualipa/300/300", bio: "Dua Lipa is an English and Albanian singer and songwriter.", monthlyListeners: 65000000 },
  { name: "Post Malone", avatarUrl: "https://picsum.photos/seed/postmalone/300/300", bio: "Austin Richard Post, known professionally as Post Malone, is an American rapper.", monthlyListeners: 62000000 },
  { name: "Ariana Grande", avatarUrl: "https://picsum.photos/seed/ariana/300/300", bio: "Ariana Grande-Butera is an American singer and actress.", monthlyListeners: 84000000 },
  { name: "Ed Sheeran", avatarUrl: "https://picsum.photos/seed/edsheeran/300/300", bio: "Edward Christopher Sheeran MBE is an English singer, songwriter and record producer.", monthlyListeners: 70000000 },
  { name: "Harry Styles", avatarUrl: "https://picsum.photos/seed/harry/300/300", bio: "Harry Edward Styles is an English singer, songwriter, and actor.", monthlyListeners: 58000000 },
  { name: "Olivia Rodrigo", avatarUrl: "https://picsum.photos/seed/olivia/300/300", bio: "Olivia Isabel Rodrigo is an American singer, songwriter, and actress.", monthlyListeners: 54000000 },
  { name: "Bad Bunny", avatarUrl: "https://picsum.photos/seed/badbunny/300/300", bio: "Benito Antonio Martínez Ocasio, known professionally as Bad Bunny, is a Puerto Rican rapper and singer.", monthlyListeners: 87000000 },
  { name: "SZA", avatarUrl: "https://picsum.photos/seed/sza/300/300", bio: "Solana Imani Rowe, known professionally as SZA, is an American singer and songwriter.", monthlyListeners: 48000000 },
  { name: "Kendrick Lamar", avatarUrl: "https://picsum.photos/seed/kendrick/300/300", bio: "Kendrick Lamar Duckworth is an American rapper and songwriter.", monthlyListeners: 52000000 },
  { name: "Rihanna", avatarUrl: "https://picsum.photos/seed/rihanna/300/300", bio: "Robyn Rihanna Fenty is a Barbadian singer, actress, and businesswoman.", monthlyListeners: 61000000 },
  { name: "Justin Bieber", avatarUrl: "https://picsum.photos/seed/bieber/300/300", bio: "Justin Drew Bieber is a Canadian singer.", monthlyListeners: 74000000 },
  { name: "Adele", avatarUrl: "https://picsum.photos/seed/adele/300/300", bio: "Adele Laurie Blue Adkins MBE is an English singer and songwriter.", monthlyListeners: 56000000 },
  { name: "Bruno Mars", avatarUrl: "https://picsum.photos/seed/brunomars/300/300", bio: "Peter Gene Hernandez, known professionally as Bruno Mars, is an American singer, songwriter, and record producer.", monthlyListeners: 67000000 },
  { name: "Lana Del Rey", avatarUrl: "https://picsum.photos/seed/lana/300/300", bio: "Elizabeth Woolridge Grant, known professionally as Lana Del Rey, is an American singer-songwriter.", monthlyListeners: 44000000 },
  { name: "Coldplay", avatarUrl: "https://picsum.photos/seed/coldplay/300/300", bio: "Coldplay are a British rock band formed in London in 1997.", monthlyListeners: 71000000 },
  { name: "Eminem", avatarUrl: "https://picsum.photos/seed/eminem/300/300", bio: "Marshall Bruce Mathers III, known professionally as Eminem, is an American rapper.", monthlyListeners: 59000000 },
  { name: "Sam Smith", avatarUrl: "https://picsum.photos/seed/samsmith/300/300", bio: "Samuel Frederick Smith is an English singer and songwriter.", monthlyListeners: 39000000 },
  { name: "Doja Cat", avatarUrl: "https://picsum.photos/seed/dojacat/300/300", bio: "Amala Ratna Zandile Dlamini, known professionally as Doja Cat, is an American rapper and singer.", monthlyListeners: 55000000 },
];

const albumData = [
  { title: "After Hours", artistIdx: 0, coverUrl: "https://picsum.photos/seed/afterhours/300/300", releaseDate: "2020-03-20" },
  { title: "Dawn FM", artistIdx: 0, coverUrl: "https://picsum.photos/seed/dawnfm/300/300", releaseDate: "2022-01-07" },
  { title: "Happier Than Ever", artistIdx: 1, coverUrl: "https://picsum.photos/seed/happier/300/300", releaseDate: "2021-07-30" },
  { title: "Certified Lover Boy", artistIdx: 2, coverUrl: "https://picsum.photos/seed/clb/300/300", releaseDate: "2021-09-03" },
  { title: "Midnights", artistIdx: 3, coverUrl: "https://picsum.photos/seed/midnights/300/300", releaseDate: "2022-10-21" },
  { title: "Future Nostalgia", artistIdx: 4, coverUrl: "https://picsum.photos/seed/futurenosta/300/300", releaseDate: "2020-03-27" },
  { title: "Hollywood's Bleeding", artistIdx: 5, coverUrl: "https://picsum.photos/seed/hollywood/300/300", releaseDate: "2019-09-06" },
  { title: "Thank U, Next", artistIdx: 6, coverUrl: "https://picsum.photos/seed/thankunext/300/300", releaseDate: "2019-02-08" },
  { title: "= (Equals)", artistIdx: 7, coverUrl: "https://picsum.photos/seed/equals/300/300", releaseDate: "2021-10-29" },
  { title: "Harry's House", artistIdx: 8, coverUrl: "https://picsum.photos/seed/harryshouse/300/300", releaseDate: "2022-05-20" },
  { title: "SOUR", artistIdx: 9, coverUrl: "https://picsum.photos/seed/sour/300/300", releaseDate: "2021-05-21" },
  { title: "Un Verano Sin Ti", artistIdx: 10, coverUrl: "https://picsum.photos/seed/verano/300/300", releaseDate: "2022-05-06" },
  { title: "SOS", artistIdx: 11, coverUrl: "https://picsum.photos/seed/szasos/300/300", releaseDate: "2022-12-09" },
  { title: "Mr. Morale & The Big Steppers", artistIdx: 12, coverUrl: "https://picsum.photos/seed/mrmorale/300/300", releaseDate: "2022-05-13" },
  { title: "30", artistIdx: 15, coverUrl: "https://picsum.photos/seed/adele30/300/300", releaseDate: "2021-11-19" },
  { title: "An Evening With Silk Sonic", artistIdx: 16, coverUrl: "https://picsum.photos/seed/silksonic/300/300", releaseDate: "2021-11-05" },
  { title: "Blue Banisters", artistIdx: 17, coverUrl: "https://picsum.photos/seed/bluebani/300/300", releaseDate: "2021-10-22" },
  { title: "Music Of The Spheres", artistIdx: 18, coverUrl: "https://picsum.photos/seed/spheres/300/300", releaseDate: "2021-10-15" },
  { title: "Music to Be Murdered By", artistIdx: 19, coverUrl: "https://picsum.photos/seed/murdered/300/300", releaseDate: "2020-01-17" },
  { title: "Planet Her", artistIdx: 21, coverUrl: "https://picsum.photos/seed/planether/300/300", releaseDate: "2021-06-25" },
];

const songData = [
  // After Hours - The Weeknd
  {
    title: "Blinding Lights", artistIdx: 0, albumIdx: 0, duration: 200,
    lyrics: `I've been tryna call\nI've been on my own for long enough\nMaybe you can show me how to love, maybe\n\nI'm going through withdrawals\nYou don't even have to do too much\nYou can turn me on with just a touch, baby\n\nI look around and\nSin City's cold and empty\nNo one's around to judge me\nI can't see clearly when you're gone\n\nI said, ooh, I'm blinded by the lights\nNo, I can't sleep until I feel your touch\nI said, ooh, I'm drowning in the night\nOh, when I'm like this, you're the one I trust\n\nI'm running out of time\n'Cause I can see the sun light up the sky\nSo I hit the road in overdrive, baby\n\nOh, the city's cold and empty\nNo one's around to judge me\nI can't see clearly when you're gone`,
  },
  {
    title: "Save Your Tears", artistIdx: 0, albumIdx: 0, duration: 215,
    lyrics: `I saw you dancing in a crowded room\nYou look so happy when I'm not with you\nBut then you saw me, caught you by surprise\nA single teardrop falling from your eye\n\nI don't know why I run away\nI'll make you cry when I run away\nTake me back 'cause I wanna stay\nSave your tears for another\nSave your tears for another day\n\nI realized I pushed you way too far\nWoke up alone, I didn't mean to make you cry\nWhen I'm not with you I'm no better off\nAnd if I ever hurt you I'm so sorry\n\nNow I don't know why I run away\nI'll make you cry when I run away\nTake me back 'cause I wanna stay\nSave your tears for another\nSave your tears for another day`,
  },
  {
    title: "In Your Eyes", artistIdx: 0, albumIdx: 0, duration: 234,
    lyrics: `In your eyes, I see the road that I would die to reach you\nIn your eyes, I see the love it takes to leave you\n\nYou've been patient with me since the start\nI tried not to fall but I'm right back\nIn your eyes, I reach\nIn your eyes, I reach\n\nOh, oh, I can feel you loving me\nOh, oh, I can feel you loving me\nIn your eyes, in your eyes\n\nNo matter how dark the night gets\nNo matter how far I run\nI always come back to you\nIn your eyes`,
  },
  {
    title: "After Hours", artistIdx: 0, albumIdx: 0, duration: 342,
    lyrics: `After hours, we can sip on something strong\nAfter hours, we can forget about it all\n\nMy heart is breaking but I cannot let you know\nSo I'm just playing the role while you're playing with my soul\n\nAnd I hate what I've become\nSo I drink until the morning comes\nAnd I'm after hours in the dark\nAnd I'm after hours\n\nSo can we be alone right here in the dark?\nI'll pretend that you are mine\nAnd you'll pretend we're fine\nAnd I'll push away the light\nAnd I'll be after hours just wasting all our time`,
  },
  // Dawn FM
  {
    title: "Take My Breath", artistIdx: 0, albumIdx: 1, duration: 228,
    lyrics: `I'm feeling electric tonight\nAll I need is you here with me baby\nForget about tomorrow night\nThrow your hands up in the air and say maybe\n\nTake my breath away\nYou take my breath away\nGirl you take my breath away\nOh, you take my breath, you take my breath away\n\nI can feel the chemicals\nRunning through my body when you touch me\nYou got me so wild now\nI need you here to complete me\n\nSo take my breath away\nYou take my breath away\nGirl you take my breath away`,
  },
  {
    title: "Sacrifice", artistIdx: 0, albumIdx: 1, duration: 189,
    lyrics: `It's not meant to be\nNo, it's not meant to be\nWe're just two worlds apart\nAnd we both know this from the start\n\nAnd it hurts to sacrifice\nWhat I want for what is right\nCan we both survive this night\nOr will love win this fight?\n\nAll my love for you is real\nBut sometimes love alone isn't quite enough to heal\nSo I'm letting you go\nLetting you go`,
  },
  {
    title: "Out of Time", artistIdx: 0, albumIdx: 1, duration: 217,
    lyrics: `Just when I thought you were there for me\nYou were out of time\nAnd I was out of mind\n\nI needed you to stay\nBut you were always out of time\nNo matter what I say\nYou were always out of time\n\nEvery time I try to hold you close\nEvery time I try to find the words\nYou're already gone before I know\nWe're always out of time\n\nSo I lay awake at night\nThinking of the ways we might have been\nIf we weren't always out of time`,
  },
  // Billie Eilish
  {
    title: "Happier Than Ever", artistIdx: 1, albumIdx: 2, duration: 299,
    lyrics: `When I'm away from you\nI'm happier than ever\nWish I could explain it better\nI wish it wasn't true, mmm\n\nYou call me again, drunk in your Benz\nDriving home under the influence\nYou scared me to death but I'm wasting my breath\n'Cause you only listen to your fans\n\nDon't make me hate you\nI don't want to 'cause that's not what I do\nDon't make me hate you\n'Cause I could, I could, I could\n\nWhen I'm away from you\nI'm happier than ever\nWish I could explain it better\nI wish it wasn't true\n\nGive me a day or two to think of something clever\nTo say to you, to say to you\nWhen I'm away from you\nI'm happier than ever`,
  },
  {
    title: "Therefore I Am", artistIdx: 1, albumIdx: 2, duration: 174,
    lyrics: `I'm not your friend\nOr anything, damn\nYou think that you're the man\nI think, therefore I am\n\nI don't want press to put\nYour name next to mine\nWe're on different lines\nSo I, I ′m just gonna say what I feel\n\nStop, what the hell are you talking about?\nHaha, I'm gonna put it simply\nI don't want you\nStop, what the hell are you talking about?\n\nI'm not your friend or anything, damn\nYou think that you're the man\nI think, therefore I am\nI think, therefore I am`,
  },
  {
    title: "NDA", artistIdx: 1, albumIdx: 2, duration: 216,
    lyrics: `Did you think I'd show up\nIn a limousine?\nNo, had a rental car\nAnd it was dark green\n\nI threw your shit in a bag\nAnd deleted your messages\nI was way more involved\nThan anyone will ever know\n\nDo you know what it's like\nTo be the one in the spotlight?\nDo you know what it's like?\nNow sign the NDA\n\nI got a secret I cannot share\nI'm gonna take it to the grave\nSign the NDA\nI know you'll never talk again\n'Cause nobody knows\nSign the NDA`,
  },
  {
    title: "Lost Cause", artistIdx: 1, albumIdx: 2, duration: 214,
    lyrics: `I used to think you were shy\nTurned out you just had nothing on your mind\nYou were running from the sun\nNow you're running from the rain again\n\nGot a new girl and it got me thinking\nYour head so empty had a lot of room\nNow I've finally figured it out\nYou were just a lost cause\n\nI knew from the start\nYou were a lost cause\nFrom the very start\nYou were a lost cause\n\nI don't miss you but I miss the feeling\nOf feeling something, anything for you`,
  },
  // Drake
  {
    title: "Way 2 Sexy", artistIdx: 2, albumIdx: 3, duration: 299,
    lyrics: `I'm too sexy for your party\nToo sexy for your party\nNo way I'm disco dancing\n\nI'm too sexy for my shirt\nToo sexy for my shirt\nSo sexy it hurts\nAnd I'm too sexy for Milan\nToo sexy for Milan\nNew York and Japan\n\nI'm a model you know what I mean\nAnd I do my little turn on the catwalk\nYeah on the catwalk on the catwalk yeah\nI do my little turn on the catwalk\n\nI'm too sexy for your party\nToo sexy for your party\nNo way I'm disco dancing`,
  },
  {
    title: "Fair Trade", artistIdx: 2, albumIdx: 3, duration: 326,
    lyrics: `I'm willing to wait for you\nIs that a fair trade?\nI've been thinking lately\n\nYou know I've always had your back\nBut lately I don't feel the same\nSomething's off, something changed\n\nIs this a fair trade?\nCan we make it work somehow?\nIs this a fair trade?\nOr are we both losing now?\n\nI gave you everything I had\nI hope that counts for something\nI gave you all my love and trust\nNow I'm wondering if I was wrong`,
  },
  {
    title: "TSU", artistIdx: 2, albumIdx: 3, duration: 218,
    lyrics: `Running through the city late night\nAll the lights look different when you're alone\nLooking for a reason to feel right\nLooking for the feeling I once known\n\nWhere do we go from here?\nI've been tryna figure that out for years\nLooking back and shedding all these tears\nFor love that should have lasted all these years\n\nSomething about us just isn't working\nSomething about us just isn't right\nI keep on searching, keep on searching\nLooking for us in the night`,
  },
  // Taylor Swift
  {
    title: "Anti-Hero", artistIdx: 3, albumIdx: 4, duration: 200,
    lyrics: `I have this thing where I get older but just never wiser\nMidnights become my afternoons\nWhen my depression works the graveyard shift all of the glamour and the trauma\nAnd the drama and the llamas\n\nIt's me, hi, I'm the problem, it's me\nAt tea time, everybody agrees\nI'll stare directly at the sun but never in the mirror\nIt must be exhausting always rooting for the anti-hero\n\nColossal sign, a cry for help\nA beacon always lit for me\nDid you hear my covert narcissism I disguise as altruism\nLike some kind of congressman?\n\nIt's me, hi, I'm the problem, it's me\nIt's me, hi, I'm the problem, it's me\nAt tea time, everybody agrees\nI'll stare directly at the sun but never in the mirror\nIt must be exhausting always rooting for the anti-hero`,
  },
  {
    title: "Lavender Haze", artistIdx: 3, albumIdx: 4, duration: 202,
    lyrics: `Meet me at midnight\nI'm damned if I do give a damn what people say\nNo deal, the 1950s sh*t they want from me\nI just wanna stay in that lavender haze\n\nStaring at the ceiling with you\nOh, you don't ever say too much\nAnd you don't really read too much into anything\n\nAll they keep asking me is if I'm gonna be your bride\nThe only kind of girl they see is a one-night or a wife\nI find it dizzying, they're bringing up my history\nBut you weren't even listening\n\nI'm just tryna stay in that lavender haze\nAll they keep asking me is if I'm gonna be your bride\nSo I'm just gonna keep on dancing in the lavender haze`,
  },
  {
    title: "Midnight Rain", artistIdx: 3, albumIdx: 4, duration: 174,
    lyrics: `He wanted it comfortable\nI wanted that pain\nHe wanted a bride\nI was making my name\n\nChasing that fame\nHe stayed the same\nAll of me changed like midnight\n\nI switched up my home, I switched up my life\nI wanted the glitz and the glam and the fame\nMidnight is me, and he is the rain\nAnd I know losing him was my mistake\n\nHe wanted the white picket fence\nI wanted the lights and the names\nChasing that fame\nHe stayed the same\nAll of me changed like midnight`,
  },
  {
    title: "Karma", artistIdx: 3, albumIdx: 4, duration: 204,
    lyrics: `You're talking down to me like I'll always be around\nYou push my buttons like you know I'm gonna snap\nSucker punch me, then just brush your shoulders off\nNow I'm just wondering what everyone will think\n\nKarma is a relaxing thought\nAren't you envious that for you it's not?\nSweet like justice, karma is a queen\nGonna track you down\n\nKarma is the guy on the chiefs\nComing straight home back to me\nKarma's a relaxing thought\nAren't you envious that for you it's not?\n\nAsk me what I learned from all those years\nAsk me what I earned from all those tears\nI ask myself this every night\nAm I too good at goodbyes?`,
  },
  // Dua Lipa
  {
    title: "Levitating", artistIdx: 4, albumIdx: 5, duration: 203,
    lyrics: `If you wanna run away with me\nI know a galaxy and I can take you for a ride\nI had a premonition that we fell into a rhythm\nWhere the music don't stop for life\n\nGlitter in the sky, glitter in my eyes\nShining just the way I like\nIf you're feeling like you need a little bit of company\nYou met me at the perfect time\n\nYou want me, I want you, baby\nMy sugarboo, I'm levitating\nThe Milky Way, we're renegading\nYeah, yeah, yeah, yeah, yeah\n\nI got you moonlight, you're my starlight\nI need you all night, come on, dance with me\nI'm levitating\n\nYou can fly away with me tonight\nBaby, let me take you for a ride\nI'm levitating`,
  },
  {
    title: "Physical", artistIdx: 4, albumIdx: 5, duration: 193,
    lyrics: `Move your body\nLet's get up and do something\nThe night is still young enough\nWe got love and time\n\nGet physical, physical\nLet me hear your body talk, your body talk\nLet me hear your body talk\n\nI'm coming at ya like a dark horse\nAre you ready for, ready for\nA perfect storm, a perfect storm\n\nNothing I can say, a total eclipse of the heart\nGet physical, physical\nLet me hear your body talk\nYour body talk, let me hear your body talk`,
  },
  {
    title: "Don't Start Now", artistIdx: 4, albumIdx: 5, duration: 183,
    lyrics: `Did a full one-eighty, crazy\nThinking 'bout the way I was\nDid the heartbreak change me? Maybe\nBut look at where I ended up\n\nI'm all good already\nSo moved on, it's scary\nI'm not where you left me at all, so\n\nIf you don't wanna see me dancing with somebody\nIf you wanna believe that anything could stop me\nDon't show up, don't come out\nDon't start caring about me now\nWalk away, you know how\nDon't start caring about me now\n\nHooking up and hanging out with somebody new\nYou are not around and honestly I am in love with it\nOoh, I'm feeling so free`,
  },
  {
    title: "Break My Heart", artistIdx: 4, albumIdx: 5, duration: 221,
    lyrics: `I always say I'm done with love\nThat I would never fall\nBut every time somebody comes along\nI always seem to fall\n\nAnd I thought I could break your heart\nBefore you break mine\nI thought we could both have fun\nBut now I realize\n\nI should have known before I let you in\nThat this would happen, this would happen\nNow I gotta turn around and break my own heart\n\nWhy can't I walk away\nWhen my heart says to stay?\nWhy can't I walk away?`,
  },
  // Post Malone
  {
    title: "Circles", artistIdx: 5, albumIdx: 6, duration: 214,
    lyrics: `We couldn't turn around\n'Til we were upside down\nI'll be the bad guy now, but no\nI ain't too proud\n\nI couldn't be there even when I tried\nYou don't believe it, we do this every time\nSeasons change and our love went cold\nFeed the flame 'cause we can't let go\n\nRun away, but we're running in circles\nRun away, run away\nI dare you to do something\nI'm waiting on you again so I don't take the blame\nRun away, but we're running in circles\n\nLet go, I got a feeling that it's time to let go\nI said so, I knew that this was doomed from the get-go\nYou thought that it was special, special\nBut it was just the sex though, the sex though`,
  },
  {
    title: "Sunflower", artistIdx: 5, albumIdx: 6, duration: 158,
    lyrics: `Needless to say, I keep her in check\nShe was all bad-bad, nevertheless\nCalling it quits now, baby, I'm a wreck\nCrash at my place, baby, you're a wreck\n\nNeedless to say, I'm keeping her in check\nShe was all bad-bad, nevertheless\nCalling it quits now, baby, I'm a wreck\nCrash at my place, baby, you're a wreck\n\nThinkin' in a bad way, losin' your grip\nScreamin' at my face, baby, don't trip\nSomeone took a big L, don't know how that felt\nLookin' at you sideways, party on tilt\n\nOoh-ooh, I thought you said don't lie\nYou're the sunflower\nI think your love would be too much\nOr you'll be left in the dust\nUnless I stuck by ya\nYou're the sunflower`,
  },
  {
    title: "Hollywood's Bleeding", artistIdx: 5, albumIdx: 6, duration: 217,
    lyrics: `Hollywood's bleeding, it's blending into everyone we know\nAll the actors' mouths are bleeding\nAll the single actors bleeding\n\nJust because they feel alone\nHollywood's bleeding\nIt's blending into everyone we know\n\nAll the angels dying and they can't feel the pain\nLooking at the sky and pretending to believe again\n\nHollywood's bleeding\nEveryone is leaving\nAll the famous people bleeding\nAll the single actors bleeding`,
  },
  // Ariana Grande
  {
    title: "7 Rings", artistIdx: 6, albumIdx: 7, duration: 178,
    lyrics: `Yeah, breakfast at Tiffany's and bottles of bubbles\nGirls with tattoos who like getting in trouble\nLashes and diamonds, ATM machines\nBuy myself all of my favorite things\n\nI want it, I got it, I want it, I got it\nYou like my hair? Gee, thanks, just bought it\nI see it, I like it, I want it, I got it\n\nBeen through some bad shit, I should be a sad bitch\nWho woulda thought it'd turn me to a savage?\nRather than be heartbroken, I'd rather do the breaking\nThank you, next, already over\nMy tears ricochet\n\nI want it, I got it, I want it, I got it\nWearing a ring, but ain't gonna call it a ring\nI want it, I got it`,
  },
  {
    title: "Thank U, Next", artistIdx: 6, albumIdx: 7, duration: 207,
    lyrics: `Thought I'd end up with Sean\nBut he wasn't a match\nWrote some songs about Ricky\nNow I listen back and think\n\nI met someone else\nWe're havin' better discussions\nI know they say I move on too fast\nBut this one gon' last\n\nThank u, next (next)\nThank u, next (next)\nThank u, next\nI'm so fuckin' grateful for my ex\n\nThank u, next (next)\nThank u, next (next)\nThank u, next\nI'm so fuckin' grateful for my ex\n\nAin't no need to apologize\nI realize that whoever my future is\nGonna be an incredible person\nJust like I know that I can be\n\nOne taught me love\nOne taught me patience\nAnd one taught me pain\nNow I'm so amazing`,
  },
  {
    title: "Break Up with Your Girlfriend", artistIdx: 6, albumIdx: 7, duration: 191,
    lyrics: `Noticed I was distracting you\nAnd every time you looked at me\nYou'd be like damn, I need to do something\nAbout this situation here\n\nSee, I can tell that you know I know\nYou feel the tension every time I walk close\nBreak up with your girlfriend, yeah, yeah\n'Cause I'm bored\n\nYou got a girl and she the one for you\nI got a problem, damn, you got a problem\nBreak up with your girlfriend, yeah, yeah\n'Cause I'm bored\n\nI know it ain't right but I don't care\nBreak up with your girlfriend, I'm bored`,
  },
  // Ed Sheeran
  {
    title: "Shivers", artistIdx: 7, albumIdx: 8, duration: 207,
    lyrics: `I took an arrow to the heart\nI never kissed a mouth that tastes like yours\nStrawberries and something more\nOoh yeah, I want it all\n\nThe way you ride and roll you got me spinning out of control\nEvery time you touch me I come alive\nI'm on fire tonight, I'm not gonna fight it\nYou give me shivers, shivers, shivers\n\nI took an arrow to the heart\nI never kissed a mouth that tastes like yours\nYou give me shivers, shivers, shivers\nCan't get enough of you\n\nWhen you dance with me to the music\nYou make my whole world rock\nI feel like this forever\nPlease, baby, never stop`,
  },
  {
    title: "Bad Habits", artistIdx: 7, albumIdx: 8, duration: 231,
    lyrics: `Every time you come around\nYou know I can't say no\nEvery time the sun goes down\nI let you take control\n\nI can feel the paradise before my world implodes\nAnd tonight had something wonderful and then you took it home\n\nMy bad habits lead to you\nMy bad habits lead to you, lead to you\n\nI was running from the sun\nI was running from the rain\nEvery time that I get numb\nYou'd make me feel again\n\nMy bad habits lead to late nights ending alone\nConversations with a stranger I barely know\nSwearing this will be the last time but it probably won't\nMy bad habits lead to you`,
  },
  {
    title: "Overpass Graffiti", artistIdx: 7, albumIdx: 8, duration: 212,
    lyrics: `We were stuck in traffic, Tuesday afternoon\nWe were tangled up in all the things we never knew\nYou were raving about something that you said we'd do\nI was hardly listening\n\nBut now I know when you come home\nYou leave your shoes inside the door\nAnd I can tell by the look in your eye\nOverpass graffiti\n\nAll these little things that make you you\nThe way your hair falls when you sleep\nThe way you bite your lower lip\nWhen you're thinking deep\n\nI'll read these walls forever\nOverpass graffiti\nYeah, I'll keep you in my heart`,
  },
  // Harry Styles
  {
    title: "As It Was", artistIdx: 8, albumIdx: 9, duration: 167,
    lyrics: `Holdin' me back\nGravity's holdin' me back\nI want you to hold out the palm of your hand\nWhy don't we leave it at that?\n\nNothin' to say\nWhen everything gets in the way\nSeems you cannot be replaced\nAnd I'm the one who will stay\n\nIn this world, it's just us\nYou know it's not the same as it was\nIn this world, it's just us\nYou know it's not the same as it was\nAs it was, as it was, as it was\n\nAnswer the phone\n"Harry, you're no good alone\nWhy are you sitting at home on the floor?\nWhat kind of pills are you on?"\nRingin' the bell and nobody's coming to help\nYour daddy lives by himself\nHe just wants to know that you're well`,
  },
  {
    title: "Late Night Talking", artistIdx: 8, albumIdx: 9, duration: 181,
    lyrics: `You've been having a hard time lately\nThings are so hard to find\nYou told me everything is getting worse\nBut you still call me when you need someone\n\nWe've been doing our late night talking\nUntil the morning comes\nWe'd say things that were better left undone\nWe've been doing our late night talking\n\nWe're always up so late\nTalking until the sunrise\nMaybe this is how\nWe fall in love\nMaybe it's how we always end up late night talking\n\nI've gotten used to your voice in my ear\nSomething about having you near\nI think we're onto something here`,
  },
  {
    title: "Watermelon Sugar", artistIdx: 8, albumIdx: 9, duration: 174,
    lyrics: `Tastes like strawberries on a summer evenin'\nAnd it sounds just like a song\nI want more berries and that summer feelin'\nIt's so wonderful and warm\n\nBreathe me in, breathe me out\nI don't know if I could ever go without\nI'm just thinking out loud\nI don't know if I could ever go without\n\nWatermelon sugar high\nWatermelon sugar high\nWatermelon sugar high\nWatermelon sugar high\nWatermelon sugar\n\nStrawberries on a summer evenin'\nBaby, you're the end of June\nI want your belly and that summer feelin'\nGetting washed away in you\n\nWatermelon sugar high\nWatermelon sugar high`,
  },
  // Olivia Rodrigo
  {
    title: "drivers license", artistIdx: 9, albumIdx: 10, duration: 242,
    lyrics: `I got my driver's license last week\nJust like we always talked about\n'Cause you were so excited for me\nTo finally drive up to your house\n\nBut today I drove through the suburbs\nCrying 'cause you weren't around\nAnd you're probably with that blonde girl\nWho always made me doubt\nShe's so much older than me\nShe's everything I'm insecure about\n\nAnd I know we weren't perfect, but I've never felt this way\nFor any one, and I just can't imagine how\nYou could be so okay now that I'm gone\n\nGuess you didn't mean what you wrote in that song about me\n'Cause you said forever now I drive alone past your street`,
  },
  {
    title: "deja vu", artistIdx: 9, albumIdx: 10, duration: 215,
    lyrics: `Car rides to Malibu\nStrawberry ice cream, one spoon for two\nAnd tradin' jackets, laughin' 'bout how small it looks on you\n\nWatchin' re-runs of Glee, bein' annoying\nSingin' in harmony\nI bet she's braggin' to all her friends\nSaying you're so unique, hmm\n\nSo when you gonna tell her\nThat we've done this before?\nWhen you gonna tell her\nThat she's getting your sloppy seconds?\n\nDoes she know that I've been there too?\nDoes she know that deja vu?\nI kinda feel sorry for her\nDo you get deja vu when she's with you?\nDo you get deja vu? Hmm`,
  },
  {
    title: "good 4 u", artistIdx: 9, albumIdx: 10, duration: 178,
    lyrics: `Well, good for you, I guess you moved on really easily\nYou found a new girl and it only took a couple weeks\nRemember when you said that you wanted to give me the world?\n\nAnd good for you, I guess that you've been working on yourself\nI guess that therapist really helped\nRemember when you told me you were afraid to open up?\n\nWell, good for you\nYou look happy and healthy, not me, if you ever cared to ask\nGood for you, you're doing great out there without me, baby\nGod, I wish that I could do that\n\nI've lost my mind, I've spent the night\nCrying on the floor of my bathroom\nBut you're so unaffected, I really don't get it\nBut I guess good for you`,
  },
  {
    title: "brutal", artistIdx: 9, albumIdx: 10, duration: 161,
    lyrics: `I want it to be like that\nI wanna be happy like that\nI wanna be pretty like that\n\nI'm so sick of seventeen\nWhere's my f***ing teenage dream?\nIf someone tells me one more time\n"Enjoy your youth," I'm gonna cry\n\nAnd I don't wanna be you\nI don't wanna be you\nAll I did was try my best\nThis the kind of thanks I get?\n\nIt's brutal out here\nIt's brutal out here\nJust saying what everyone's thinking\nIt's brutal out here`,
  },
  // Bad Bunny
  {
    title: "Me Porto Bonito", artistIdx: 10, albumIdx: 11, duration: 178,
    lyrics: `Chencho, baby\nTú me dices cómo quieres que me porte\nSi me porto malo o si me porto bonito\n\nSi tú me tratas bien, yo me porto bonito\nSi tú me tratas bien, yo me porto bonito\nTú dices "Me porto bonito"\n\nChica, yo te gusto aunque no lo admitas\nContigo toda la noche sería infinita\nY tú con él, ¿para qué?\nSi el tiempo que pierdes conmigo lo pasas bien\n\nMe porto bonito\nSi tú me tratas bien\nMe porto bonito\nMe porto bonito\nMe porto bonito contigo`,
  },
  {
    title: "Tití Me Preguntó", artistIdx: 10, albumIdx: 11, duration: 248,
    lyrics: `Mi titi me preguntó\nQue si tengo muchas mujeres\nY yo le dije que no\nPero tengo varias que me quieren\n\nMi titi me preguntó\nElla siempre está en los chismes\nY yo le dije que no\nPero tengo varias, no sé cómo describir\n\nNo quiero novia\nNo quiero compromiso\nSolo quiero una que me dé lo que yo pido\nUna con quien pueda hablar, que sea amiga\nQue no le importe si salgo pa' afuera a darle\n\nMi titi me preguntó\nQue si tengo muchas mujeres`,
  },
  {
    title: "Efecto", artistIdx: 10, albumIdx: 11, duration: 191,
    lyrics: `El efecto que tú me has dado\nNo me lo han dado ni el alcohol\nEl efecto que tú me has dado\nEres lo más rico que probé\n\nY tú sabes que conmigo\nTe lo pasas súper bien\nY yo sé que tú lo sabes\nY no lo quieres admitir\n\nEl efecto que tú me das\nTe quedas en mi mente\nEl efecto que tú me das\nDime si lo sientes\n\nEfecto, efecto\nEfecto que tú me das\nEfecto, efecto\nEfecto que tú me das`,
  },
  // SZA
  {
    title: "Kill Bill", artistIdx: 11, albumIdx: 12, duration: 153,
    lyrics: `I hate to say it but I might have more bad days than good\nAnd I hate to say it but every single night I spend alone\nI think of you, I think of you\n\nI'd rather be in jail if I could see your face\nThan be in this empty house all in my head\nWould it be enough to kill you, take the blame?\nBe locked away, but still remember your face\n\nI might kill my ex, I still love him, though\nRather be in jail than alone\nI might kill my ex, I still love him, though\nRather be in jail than alone\n\nI hate to say it but this might be it for me\nJust one more chance, would you give it to me?`,
  },
  {
    title: "Shirt", artistIdx: 11, albumIdx: 12, duration: 218,
    lyrics: `You've been gone for a minute\nBut every night I go to sleep alone\nI picture you there lying beside me\nLike you used to do when we were home\n\nI still got your shirt\nHanging in my closet\nI should let it go, let it go\nI still got your shirt\nHanging on my shoulder\nI should let it go\n\nBut I'm addicted to the smell of you\nThe sweetness and the salt of you\nI don't know how to end this\nJust wanted to call to remind me\n\nI still got your shirt\nCan't help myself, I still got it\nI still got your shirt`,
  },
  {
    title: "Special", artistIdx: 11, albumIdx: 12, duration: 216,
    lyrics: `Do you really think I want this?\nDo you think I want your love?\nEvery night I've been pretending\nI am somewhere far above\n\nI don't want to be special\nIf special means someone\nWho's treated like an afterthought\nAnd overlooked when all is done\n\nOh, am I special to you?\nIs this the love we dreamed about?\nAm I special to you?\nOr are you just too scared to let me go?\n\nI can take the blame\nFor every fight we've ever had\nIf you just tell me something real\nTell me that I make you sad`,
  },
  // Kendrick Lamar
  {
    title: "The Heart Part 5", artistIdx: 12, albumIdx: 13, duration: 312,
    lyrics: `I was gonna take my time with this one\nBut you know what, I change my mind\nLet me talk my shit\n\nI can morph into anything\nAt any given time if the people relate\nI could morph into a killer, a priest, a chief, a queen\nDepends on what the season is\n\nAlright, I've had enough of this\nAll y'all haters look at me\nWhen we see you, we gon' cut the check\nI'm the biggest rapper in the world\n\nThey not ready for the heart part five\nThink about it, this is the swan song\nThe world needs medicine, I am the doctor\nEvery bar is something deeper than you thought`,
  },
  {
    title: "N95", artistIdx: 12, albumIdx: 13, duration: 256,
    lyrics: `Hello, new world, all the boys and girls\nI got some true stories 'bout a boy that struggled\nBut not today, maybe another day\nRight now I need you to take off that mask\n\nTake it off, yeah, take it off\nTake off that mask, let me see your face\nTake it off, take it off now\nShow the world who you really are\n\nWhat is a war when the war is within?\nN95 can't hide from your own face\nN95 can't hide from your own face\n\nGet off the internet, go touch some grass\nLife is not a game, time to wake up fast\nGet off your phone, this is real life\nLook in the mirror, who do you see tonight?`,
  },
  {
    title: "Rich Spirit", artistIdx: 12, albumIdx: 13, duration: 195,
    lyrics: `I always let the other side get hyped up\nThat's how you know I'm unbothered\nSee, what I found out is that the energy you give\nIs the energy you get back\n\nRich in spirit, rich in mind\nRich in soul, not in time\nCounting money, counting days\nSomething's lost, something's gained\n\nI'm rich in spirit\nCan't buy what I got\nAll the money in the world\nCouldn't take what I got\n\nI keep my peace intact\nAnd let the rest fall where they fall\nBecause a rich spirit\nIs worth more than it all`,
  },
  // Adele
  {
    title: "Easy On Me", artistIdx: 15, albumIdx: 14, duration: 225,
    lyrics: `There ain't no gold in this river\nThat I've been washing my hands in forever\nI know there is hope in these waters\nBut I can't bring myself to swim when I am drowning in this silence\nBaby, let me in\n\nGo easy on me, baby\nI was still a child\nDidn't get the chance to feel the world around me\nI had no time to choose what I chose to do\nSo go easy on me\n\nThere ain't no room for things to change\nWhen we are both so deeply stuck in our ways\nYou can't deny how hard I've tried\nI changed who I was to put you both first\nBut now I give up\n\nGo easy on me, baby\nI was still a child\nI had good intentions and the highest hopes\nBut I know right now it probably doesn't even show\nGo easy on me`,
  },
  {
    title: "Hello", artistIdx: 15, albumIdx: 14, duration: 295,
    lyrics: `Hello, it's me\nI was wondering if after all these years you'd like to meet\nTo go over everything\nThey say that time's supposed to heal ya, but I ain't done much healing\n\nHello, can you hear me?\nI'm in California dreaming about who we used to be\nWhen we were younger and free\nI've forgotten how it felt before the world fell at our feet\n\nThere's such a difference between us\nAnd a million miles\n\nHello from the other side\nI must have called a thousand times\nTo tell you I'm sorry, for everything that I've done\nBut when I call you never seem to be home\n\nHello from the outside\nAt least I can say that I've tried\nTo tell you I'm sorry for breaking your heart\nBut it don't matter, it clearly doesn't tear you apart anymore`,
  },
  {
    title: "Rolling in the Deep", artistIdx: 15, albumIdx: 14, duration: 228,
    lyrics: `There's a fire starting in my heart\nReaching a fever pitch and it's bringing me out the dark\nFinally I can see you crystal clear\nGo ahead and sell me out and I'll lay your ship bare\n\nSee how I leave with every piece of you\nDon't underestimate the things that I will do\n\nWe could have had it all\nRolling in the deep\nYou had my heart inside of your hand\nAnd you played it to the beat\n\nBaby, I have no story to be told\nBut I've heard one on you and I'm gonna make your head burn\nThink of me in the depths of your despair\nMake a home down there as mine sure won't be shared\n\nWe could have had it all\nRolling in the deep\nYou had my heart inside of your hand\nBut you played it with a beating`,
  },
  // Bruno Mars / Silk Sonic
  {
    title: "Leave the Door Open", artistIdx: 16, albumIdx: 15, duration: 244,
    lyrics: `Don't you close your eyes, close your eyes\nYou left and made me realize\nThat you're the one I need\n\nI'll cook your favorite meal\nSet the table with the good dishes and light these candles\nI'm gonna leave the door open\n\nAre you up? Are you down?\nBaby text me back right now\nYou ain't gotta knock, you just pop right in\nYou already know that the door is open\n\nTell your friends that you're coming back\nI got champagne on ice and the whole room lit\nTell your friends that you're coming back\nLeave the door open for you\n\nI'll leave the door open\nGonna leave the door open\nGirl, I'm hoping that you feel the way I feel\nLeave the door open`,
  },
  {
    title: "Smokin Out the Window", artistIdx: 16, albumIdx: 15, duration: 224,
    lyrics: `Had me thinking that she was the one\nWas always there to make sure I was good\nWalking me to church every Sunday morning\nHad me thinking she was heaven-sent\n\nI can't believe what she's done to me\nBut fool me twice then shame on me\nI'll be damned if I saw it coming\nI was smokin' out the window\n\nI must've spent three, four thousand at the restaurant\nThen she used my card to take her ex to the same restaurant\nThis girl is a muthaf***er, a cold-blooded muthaf***er\nI was smokin' out the window\n\nTryin' to figure it all out\nSmokin' out the window\nShooting my shot with tears in my eyes`,
  },
  {
    title: "Put On a Smile", artistIdx: 16, albumIdx: 15, duration: 218,
    lyrics: `All my life I been putting on a show\nAll my life I been playing this role\nAnd it hurts 'cause no one really knows\nWhat I go through behind this smile\n\nSo I put on a smile\nFor you I put on a smile\nJust to make it through another day\nI put on a smile\n\nAll the world's a stage they say\nAnd we're all just actors playing\nBut when I take off this costume at night\nAnd the curtain falls on the scene\n\nI just wanna be real\nI just wanna feel what's real\nDrop the mask and let somebody see\nWhat's behind this smile`,
  },
  // Lana Del Rey
  {
    title: "Arcadia", artistIdx: 17, albumIdx: 16, duration: 298,
    lyrics: `Do you know how much I love you?\nYou're the whole world to me\nWhen the sun's setting over the hills\nI'm reminded you were always there\n\nIn the green light, in Arcadia\nI find you everywhere\nIn the soft light, in Arcadia\nI find you everywhere\n\nEverything's ending\nSomething's beginning\nAnd I don't know what awaits us\nIn the land where we belong\n\nArcadia, my place in the sun\nArcadia, where I finally became\nSomeone I recognized in the mirror\nSomething beautiful I had never seen`,
  },
  {
    title: "Blue Banisters", artistIdx: 17, albumIdx: 16, duration: 361,
    lyrics: `I painted my front door blue\nI've been thinking of you\nSomehow it brings me back\nTo something new\n\nAnd all the girls in their summer dresses\nLooking like a dream\nAll the girls with their garden parties\nDrinking lemonade\n\nBlue banisters, blue shutters\nBlue roses everywhere\nBlue banisters, blue letters\nBlue eyes that used to stare into mine\n\nI used to think you'd stay forever\nI used to think you were mine\nBut now I paint the railings blue\nAnd think of what we left behind`,
  },
  {
    title: "Text Book", artistIdx: 17, albumIdx: 16, duration: 254,
    lyrics: `You fit the definition of someone\nI could fall in love with\nYou're textbook perfect\nEverything I've ever wanted\n\nTextbook, chapter one\nThat's where we first began\nTextbook romance\nI should have read the signs\n\nI know it's wrong but something tells me\nYou're exactly what I'm looking for\nTextbook love, textbook lies\nTextbook everything and nothing more\n\nBut you are textbook perfect\nEven the flaws I see\nAre textbook beautiful to me\nTextbook, textbook\nYou fit the definition`,
  },
  // Coldplay
  {
    title: "My Universe", artistIdx: 18, albumIdx: 17, duration: 230,
    lyrics: `You, you are my universe\nAnd I just want to put you first\nAnd you, you are my universe\nAnd I, and I\n\nIn the night, I lie and look up at you\nWhen the morning comes, I watch you rise\nThere's a paradise they couldn't capture\nThat feeling of reaching you\n\nYou, you are my universe\nAnd I just want to put you first\nAnd you, you are my universe\n\nThey said that we can't be together\nBecause we come from different sides\nWe're in the stars tonight\nYou, you are my universe\n\nYou and me\nWe're meant to be in harmony\nYou, you are my universe`,
  },
  {
    title: "Higher Power", artistIdx: 18, albumIdx: 17, duration: 218,
    lyrics: `You've got a higher power\nA higher power\nA higher power\n\nBaby, you light up my world every hour\nOoh, every hour\nBaby, you light up the room every hour\n\nI was down and then you found me\nEvery second I need you around me\nBut you moved to a different galaxy\nAnd oh, I need you, I need you to set me free\n\nYou've got a higher power\nA higher power\nI need that higher power\n\nEverywhere I go, I know that you are with me\nLove is all I know, you are the one thing`,
  },
  {
    title: "Let Somebody Go", artistIdx: 18, albumIdx: 17, duration: 240,
    lyrics: `It's easy to fall in love, it's harder to let somebody go\nIt's easy to fall in love, it's harder to let somebody go\n\nAnd now here we are at the end\nI don't know how we got here\nBut I know I've gotta let you go\nEven though I don't know how\n\nIt's so easy to fall in love\nBut it's so hard\nHarder to let somebody go\nSo hard\n\nEvery step you take away from me\nIs a step I take to set you free\nI know that you deserve the world\nSo I'll let somebody else give it to you\n\nIt's easy to fall in love\nIt's harder to let somebody go`,
  },
  // Eminem
  {
    title: "Godzilla", artistIdx: 19, albumIdx: 18, duration: 237,
    lyrics: `Knock knock, let the devil in\nMalevolent as ever been, medicine is deadenin'\nSeverance, severin' the head and then\nGo get the evidence, I better check my schedule\n\nGot a couple of important things to do\nI'll record some hits and forget the world is on fire\nI'm Godzilla, I'm back to set the record\nStraight on fire, feel the fire from under the wire\n\nGodzilla\nHad a Kodak moment\nI'm a monster\nI'm a rolling thunder, clapping\n\nGodzilla\nThunder clapping\nGodzilla in the flesh\nI'm a monster, I'm Godzilla`,
  },
  {
    title: "Darkness", artistIdx: 19, albumIdx: 18, duration: 323,
    lyrics: `Here I am alone again\nTurning down the television\nI couldn't sleep, I think about you all the time\nI feel the darkness coming down\n\nI'm surrounded by the darkness\nSomewhere someone hears me in the darkness\nFeel the darkness coming down\nFeel the darkness\n\nFrom the windowsill of my hotel room\nLas Vegas lights in the distance\nNo one knows my name\nI'm just a room number on a door\n\nEveryone, take a bow\nThis is the last song I'll ever write for you\nIf there's a God, can he hear me now?\nMaybe I'll see you on the other side`,
  },
  {
    title: "Leaving Heaven", artistIdx: 19, albumIdx: 18, duration: 342,
    lyrics: `I always wanted to go to heaven\nBut if you're not there, it's hell to me\nAnd if leaving heaven means I get to be with you\nThen I'll leave heaven for you\n\nI never thought I'd make it this far\nBut here I am, still standing\nAnd if there's a price to pay\nFor staying here on earth\n\nThen I'll pay it every day\nLeaving heaven for you\nLeaving heaven just to stay\nWith everything I hold dear\n\nIf leaving heaven means I stay beside you\nThen lead the way\nLeaving heaven, leaving heaven\nFor one more day with you`,
  },
  // Doja Cat
  {
    title: "Woman", artistIdx: 21, albumIdx: 19, duration: 197,
    lyrics: `I'm a boss, I'm a leader\nI eat beats for breakfast and I'm never gonna stop\nCall me a woman\nI'm a woman\n\nI'm a woman\nI'm a natural woman\nI don't need no man to validate me\nI'm a natural woman\n\nMaybe a woman\nYou could never break me\nYou think you're gonna shake me?\nI'm a natural woman\n\nI know what I want and I know what I need\nNo one's gonna tell me what to do or be\nI'm a woman, a natural woman\nFull of fire and light, I'm a natural woman`,
  },
  {
    title: "Kiss Me More", artistIdx: 21, albumIdx: 19, duration: 208,
    lyrics: `Can you stay a little longer?\nIs it me or am I getting stronger?\nWith every kiss from you I feel it more\n\nKiss me more, kiss me more\nBaby kiss me like you never gonna do it again\nKiss me more, kiss me more\n\nI know the feeling of a touch that could unravel me\nI know the feeling when you pull me close\nKiss me more, kiss me more\n\nDo you feel the way I feel?\nIs it real or is it not?\nDo you feel the way I feel?\nCause every time you're here I need more\n\nKiss me more\nBaby, kiss me more\nKiss me more, kiss me more`,
  },
  {
    title: "Need to Know", artistIdx: 21, albumIdx: 19, duration: 218,
    lyrics: `Boy, I been feeling so alone\nLooking at my phone, checking every moment\nI need to know\nDo you think about me when you're with her?\n\nI need to know\nIf this is real or just for show\nI need to know\nDo you feel it like I feel it?\n\nAre you thinking what I'm thinking?\nOr am I imagining?\nI need to know, baby I need to know\n\nEvery time you call me up it's midnight\nEvery time you call it's your move\nI need to know\nAre we something or just nothing?\nI need to know, I need to know`,
  },
];

const playlistData = [
  { name: "Best of 2026 - Top 100 Hits", description: "The biggest songs of 2026", coverUrl: "https://picsum.photos/seed/best2026/300/300" },
  { name: "Discover Weekly", description: "Your shortcut to hidden gems, deep cuts and new music every Monday", coverUrl: "https://picsum.photos/seed/discoverweekly/300/300" },
  { name: "Daily Mix 1", description: "The Weeknd, Billie Eilish, Drake and more", coverUrl: "https://picsum.photos/seed/dailymix1/300/300" },
  { name: "Daily Mix 2", description: "XXXTENTACION, Juice WRLD, Don Toliver and more", coverUrl: "https://picsum.photos/seed/dailymix2/300/300" },
  { name: "Daily Mix 3", description: "JBEE, Nemzzz, Kidwild and more", coverUrl: "https://picsum.photos/seed/dailymix3/300/300" },
  { name: "Daily Mix 4", description: "JENNIE, BLACKPINK, KATSEYE and more", coverUrl: "https://picsum.photos/seed/dailymix4/300/300" },
  { name: "Liked Songs", description: "All your liked songs in one place", coverUrl: "https://picsum.photos/seed/likedsongs/300/300" },
  { name: "Chill Vibes", description: "Relax and unwind with these smooth tracks", coverUrl: "https://picsum.photos/seed/chillvibes/300/300" },
  { name: "Workout Beats", description: "Power through your workout with these energetic tracks", coverUrl: "https://picsum.photos/seed/workout/300/300" },
  { name: "Late Night Drive", description: "Perfect soundtrack for driving at night", coverUrl: "https://picsum.photos/seed/latenight/300/300" },
  { name: "Pop Hits 2024", description: "The biggest pop songs of 2024", coverUrl: "https://picsum.photos/seed/pophits/300/300" },
  { name: "Rap Caviar", description: "The biggest hip-hop tracks right now", coverUrl: "https://picsum.photos/seed/rapcaviar/300/300" },
  { name: "Acoustic Morning", description: "Start your day with these soothing acoustic songs", coverUrl: "https://picsum.photos/seed/acoustic/300/300" },
  { name: "Party Anthems", description: "Turn up the volume with these crowd-pleasers", coverUrl: "https://picsum.photos/seed/party/300/300" },
  { name: "R&B Mix", description: "Smooth R&B for any mood", coverUrl: "https://picsum.photos/seed/rnbmix/300/300" },
  { name: "Throwback Thursday", description: "Classic hits from the 2000s and 2010s", coverUrl: "https://picsum.photos/seed/throwback/300/300" },
];

async function seed() {
  console.log("Seeding database...");

  // Clear existing data
  await db.delete(playlistSongsTable);
  await db.delete(playlistsTable);
  await db.delete(songsTable);
  await db.delete(albumsTable);
  await db.delete(artistsTable);

  // Insert artists
  console.log("Inserting artists...");
  const insertedArtists = await db.insert(artistsTable).values(artists).returning();
  console.log(`Inserted ${insertedArtists.length} artists`);

  // Insert albums
  console.log("Inserting albums...");
  const albumsToInsert = albumData.map(a => ({
    title: a.title,
    artistId: insertedArtists[a.artistIdx].id,
    coverUrl: a.coverUrl,
    releaseDate: a.releaseDate,
  }));
  const insertedAlbums = await db.insert(albumsTable).values(albumsToInsert).returning();
  console.log(`Inserted ${insertedAlbums.length} albums`);

  // Insert songs
  console.log("Inserting songs...");
  const songsToInsert = songData.map((s, i) => ({
    title: s.title,
    artistId: insertedArtists[s.artistIdx].id,
    albumId: insertedAlbums[s.albumIdx].id,
    duration: s.duration,
    audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    coverUrl: insertedAlbums[s.albumIdx].coverUrl,
    liked: i % 7 === 0,
    lyrics: s.lyrics,
  }));
  const insertedSongs = await db.insert(songsTable).values(songsToInsert).returning();
  console.log(`Inserted ${insertedSongs.length} songs`);

  // Insert playlists
  console.log("Inserting playlists...");
  const insertedPlaylists = await db.insert(playlistsTable).values(
    playlistData.map(p => ({ ...p, isPublic: true }))
  ).returning();
  console.log(`Inserted ${insertedPlaylists.length} playlists`);

  // Add songs to playlists
  console.log("Adding songs to playlists...");
  const playlistSongsToInsert = [];
  for (let pi = 0; pi < insertedPlaylists.length; pi++) {
    const playlist = insertedPlaylists[pi];
    // Add 8-15 random songs to each playlist
    const numSongs = 8 + (pi % 8);
    for (let si = 0; si < numSongs; si++) {
      const songIdx = (pi * 7 + si * 3) % insertedSongs.length;
      playlistSongsToInsert.push({
        playlistId: playlist.id,
        songId: insertedSongs[songIdx].id,
        position: si,
      });
    }
  }
  await db.insert(playlistSongsTable).values(playlistSongsToInsert);
  console.log(`Added ${playlistSongsToInsert.length} playlist-song associations`);

  console.log("Seeding complete!");
}

seed().catch(console.error).finally(() => process.exit(0));
