/**
 * Offline Russian and Ukrainian vocabulary for the translator panel.
 *
 * This is a glossary, not a translation model: it maps words and set phrases to
 * short English equivalents. The vocabulary is weighted towards what actually
 * turns up on shortwave — numbers stations, military and aeronautical traffic,
 * weather bulletins, time signals and news bulletins — rather than general
 * conversation, and every gloss is deliberately terse.
 *
 * Entries are written as `word = gloss` lines so the lists stay readable and
 * easy to extend. Several spellings of one headword are separated by `|`.
 */

type Lexicon = Record<string, string | undefined>;

function parseDict(source: string): Lexicon {
  const out: Lexicon = {};
  for (const line of source.split('\n')) {
    const text = line.trim();
    if (!text || text.startsWith('#')) continue;
    const eq = text.indexOf('=');
    if (eq < 1) continue;
    const gloss = text.slice(eq + 1).trim();
    for (const key of text.slice(0, eq).split('|')) {
      const word = key.trim().toLowerCase();
      if (word) out[word] = gloss;
    }
  }
  return out;
}

const RU_SOURCE = `
# ── numbers ───────────────────────────────────────────────────────────────
ноль|нуль = zero
один|одна|одно = one
два|две = two
три = three
четыре = four
пять = five
шесть = six
семь = seven
восемь = eight
девять = nine
десять = ten
одиннадцать = eleven
двенадцать = twelve
тринадцать = thirteen
четырнадцать = fourteen
пятнадцать = fifteen
шестнадцать = sixteen
семнадцать = seventeen
восемнадцать = eighteen
девятнадцать = nineteen
двадцать = twenty
тридцать = thirty
сорок = forty
пятьдесят = fifty
шестьдесят = sixty
семьдесят = seventy
восемьдесят = eighty
девяносто = ninety
сто = hundred
двести = two hundred
триста = three hundred
четыреста = four hundred
пятьсот = five hundred
тысяча = thousand
миллион = million
первый = first
второй = second
третий = third
четвёртый|четвертый = fourth
пятый = fifth
последний = last
половина = half
четверть = quarter
группа = group
цифра = digit
число = number / date
номер = number
количество = quantity
раз = time (occurrence)

# ── time and date ─────────────────────────────────────────────────────────
время = time
час = hour
часа|часов = hours / o'clock
минута|минут|минуты = minute(s)
секунда|секунд = second(s)
сутки = 24 hours
день|дня = day
ночь|ночи = night
утро|утра = morning
вечер|вечера = evening
полдень = noon
полночь = midnight
сегодня = today
завтра = tomorrow
вчера = yesterday
сейчас = now
потом = later
рано = early
поздно = late
неделя = week
месяц = month
год|года|лет = year(s)
понедельник = Monday
вторник = Tuesday
среда = Wednesday
четверг = Thursday
пятница = Friday
суббота = Saturday
воскресенье = Sunday
январь|января = January
февраль|февраля = February
март|марта = March
апрель|апреля = April
май|мая = May
июнь|июня = June
июль|июля = July
август|августа = August
сентябрь|сентября = September
октябрь|октября = October
ноябрь|ноября = November
декабрь|декабря = December
московское = Moscow (time)

# ── radio procedure ───────────────────────────────────────────────────────
приём|прием = over / reception
передача = transmission
передать|передаю|передаём|передаем|передаёт|передает|передают = to transmit / transmitting
принимать|принимаю = to receive / receiving
связь = communications / contact
радио = radio
радиостанция = radio station
станция = station
частота = frequency
канал = channel
волна = wave / band
антенна = antenna
сигнал = signal
помехи = interference
шум = noise
громко = loud
тихо = quiet
слышимость = readability
слышу = I hear
слышите = do you hear
повторите = repeat (imperative)
повторяю = I repeat
повторяем = we repeat
принято = received / acknowledged
понял = understood
подтверждаю = I confirm
сообщаю = I report
прошу = I request
ждите = stand by
слушаю = I am listening
конец = end
начало = beginning
вызов = call
позывной = callsign
работает = is operating
проверка = check / test
настройка = tuning
мощность = power
эфир = the air / on air
запись = recording
сообщение = message
текст = text
бедствие = distress
помощь = help
срочно = urgent
внимание = attention
слушайте = listen
говорит = this is / speaking
ответьте = answer (imperative)
приказ = order
команда = command / team
сводка = bulletin / summary

# ── military and operational ──────────────────────────────────────────────
монолит = Monolit (station callsign)
задача = task
цель = target
объект = object / facility
район = area / district
рубеж = line / boundary
пункт = point
часть = unit / part
полк = regiment
батальон = battalion
рота = company (unit)
взвод = platoon
дивизия = division
бригада = brigade
штаб = headquarters
командир = commander
офицер = officer
солдат = soldier
боец = fighter
учения = exercise / drill
тревога = alarm
готовность = readiness / standby
боевой|боевая = combat
оружие = weapon
ракета = missile / rocket
самолёт|самолет = aircraft
вертолёт|вертолет = helicopter
танк = tank
корабль = ship
лодка = boat / submarine
подводная = underwater / submarine
граница = border
аэродром = airfield
порт = port
база = base
склад = depot / store
колонна = column / convoy
движение = movement / traffic
выдвижение = advance
отход = withdrawal
атака = attack
оборона = defence
огонь = fire
стрельба = shooting
взрыв = explosion
потери = losses
раненые = wounded
убитые = killed
пленный = prisoner
разведка = reconnaissance / intelligence
наблюдение = observation
координаты = coordinates
квадрат = grid square
азимут = bearing
дальность = range
высота = altitude / height
скорость = speed
курс = course / heading
направление = direction
приказываю = I order
выполнять = to carry out
отбой = stand down / all clear

# ── weather and measurement ───────────────────────────────────────────────
погода = weather
ветер = wind
дождь = rain
снег = snow
туман = fog
облачно = cloudy
ясно = clear
температура = temperature
давление = pressure
градус|градусов = degree(s)
мороз = frost
тепло = warm
холодно = cold
буря = storm
гроза = thunderstorm
видимость = visibility
метр|метров = metre(s)
километр|километров = kilometre(s)
тонна|тонн = tonne(s)
процент = per cent

# ── places and directions ─────────────────────────────────────────────────
север = north
юг = south
восток = east
запад = west
северный = northern
южный = southern
восточный = eastern
западный = western
город = city
село = village
область = region / oblast
край = territory / edge
река = river
море = sea
озеро = lake
гора = mountain
лес = forest
дорога = road
мост = bridge
улица = street
аэропорт = airport
вокзал = station (rail)
москва = Moscow
киев = Kyiv
россия = Russia
украина = Ukraine
белоруссия = Belarus
крым = Crimea
донецк = Donetsk
харьков = Kharkiv
одесса = Odesa
львов = Lviv
минск = Minsk

# ── people and general nouns ──────────────────────────────────────────────
человек = person
люди = people
имя = name
фамилия = surname
женщина = woman
мужчина = man
ребёнок|ребенок = child
семья = family
дом = house / home
работа = work
школа = school
больница = hospital
вода = water
хлеб = bread
деньги = money
машина = car / machine
поезд = train
документ = document
список = list
письмо = letter
книга = book
страна = country
народ = people / nation
власть = authorities
правительство = government
президент = president
министр = minister
армия = army
флот = navy
полиция = police
милиция = militia (police)
граждане = citizens
новости = news
газета = newspaper
телевидение = television

# ── verbs ─────────────────────────────────────────────────────────────────
быть = to be
есть = there is / to eat
был|была|было|были = was / were
будет|будут = will be
идти|идёт|идет = to go / is going
ехать = to travel
прибыть|прибыл = to arrive / arrived
выйти = to leave / go out
начать|начал = to begin / began
начинаю = I am beginning
закончить = to finish
делать = to do
сделать = to do / complete
знать = to know
видеть = to see
слышать = to hear
говорить = to speak
сказать = to say
дать = to give
взять = to take
работать = to work
ждать = to wait
ответить = to answer
сообщить = to report
доложить = to report (to a superior)
выполнить = to carry out
получить = to receive
отправить = to send
перейти = to cross / switch
остановить = to stop
продолжать = to continue
подтвердить = to confirm
отменить = to cancel
проверить = to check
найти = to find
искать = to search
помочь = to help
нужно = it is necessary
можно = it is possible / may
нельзя = must not
должен|должна = must
находится = is located
имеется = is available

# ── function words ────────────────────────────────────────────────────────
и = and
или = or
но = but
не = not
нет = no / there is no
да = yes
в|во = in / into
на = on / to
с|со = with / from
из = from / out of
к|ко = towards
по = along / by
за = behind / for
под = under
над = above
при = at / during
для = for
о|об = about
от = from
до = until / up to
после = after
перед = before
между = between
через = through / in (time)
без = without
что = what / that
кто = who
где = where
куда = where to
когда = when
как = how / as
почему = why
сколько = how many
какой = which
этот|эта|это = this
тот|та|то = that
все = all / everyone
всё = everything
много = many
мало = few
другой = other
новый = new
старый = old
большой = large
маленький|малый = small
хороший = good
плохой = bad
мы = we
вы = you (plural / formal)
они = they
я = I
ты = you (singular)
он = he
она = she
оно = it
наш|наша = our
ваш|ваша = your
его = his / its
её|ее = her
их = their
свой = one's own
сам = self
`;

const UK_SOURCE = `
# ── numbers ───────────────────────────────────────────────────────────────
нуль|нуля = zero
один|одна|одне = one
два|дві = two
три = three
чотири = four
п'ять|пять = five
шість = six
сім = seven
вісім = eight
дев'ять|девять = nine
десять = ten
одинадцять = eleven
дванадцять = twelve
тринадцять = thirteen
чотирнадцять = fourteen
п'ятнадцять|пятнадцять = fifteen
шістнадцять = sixteen
сімнадцять = seventeen
вісімнадцять = eighteen
дев'ятнадцять|девятнадцять = nineteen
двадцять = twenty
тридцять = thirty
сорок = forty
п'ятдесят|пятдесят = fifty
шістдесят = sixty
сімдесят = seventy
вісімдесят = eighty
дев'яносто|девяносто = ninety
сто = hundred
тисяча = thousand
мільйон = million
перший = first
другий = second
третій = third
четвертий = fourth
останній = last
половина = half
група = group
цифра = digit
число = number / date
номер = number
кількість = quantity

# ── time and date ─────────────────────────────────────────────────────────
час = hour / time
години|годин = hours
хвилина|хвилин = minute(s)
секунда|секунд = second(s)
доба = 24 hours
день|дня = day
ніч|ночі = night
ранок|ранку = morning
вечір|вечора = evening
опівдні = at noon
опівночі = at midnight
сьогодні = today
завтра = tomorrow
вчора = yesterday
зараз = now
потім = later
рано = early
пізно = late
тиждень = week
місяць = month
рік|року|років = year(s)
понеділок = Monday
вівторок = Tuesday
середа = Wednesday
четвер = Thursday
п'ятниця|пятниця = Friday
субота = Saturday
неділя = Sunday
січень|січня = January
лютий|лютого = February
березень|березня = March
квітень|квітня = April
травень|травня = May
червень|червня = June
липень|липня = July
серпень|серпня = August
вересень|вересня = September
жовтень|жовтня = October
листопад|листопада = November
грудень|грудня = December

# ── radio procedure ───────────────────────────────────────────────────────
прийом|прийому = over / reception
передача = transmission
передавати = to transmit
приймати = to receive
зв'язок|звязок = communications / contact
радіо = radio
радіостанція = radio station
станція = station
частота = frequency
канал = channel
хвиля = wave / band
антена = antenna
сигнал = signal
завади = interference
шум = noise
гучно = loud
тихо = quiet
чути = to hear / audible
чую = I hear
повторіть = repeat (imperative)
повторюю = I repeat
прийнято = received / acknowledged
зрозумів = understood
підтверджую = I confirm
повідомляю = I report
прошу = I request
чекайте = stand by
слухаю = I am listening
кінець = end
початок = beginning
виклик = call
позивний = callsign
працює = is operating
перевірка = check / test
налаштування = tuning
потужність = power
ефір = the air / on air
запис = recording
повідомлення = message
текст = text
допомога = help
терміново = urgently
увага = attention
слухайте = listen
говорить = this is / speaking
відповідайте = answer (imperative)
наказ = order
команда = command / team
зведення = bulletin / summary

# ── military and operational ──────────────────────────────────────────────
завдання = task
ціль|мета = target / aim
об'єкт|обєкт = object / facility
район = area / district
рубіж = line / boundary
пункт = point
частина = unit / part
полк = regiment
батальйон = battalion
рота = company (unit)
взвод = platoon
дивізія = division
бригада = brigade
штаб = headquarters
командир = commander
офіцер = officer
солдат = soldier
боєць = fighter
навчання = exercise / training
тривога = alarm
готовність = readiness / standby
бойовий|бойова = combat
зброя = weapon
ракета = missile / rocket
літак = aircraft
гелікоптер|вертоліт = helicopter
танк = tank
корабель = ship
човен = boat
підводний = underwater / submarine
кордон = border
аеродром = airfield
порт = port
база = base
склад = depot / store
колона = column / convoy
рух = movement / traffic
відхід = withdrawal
атака = attack
оборона = defence
вогонь = fire
стрільба = shooting
вибух = explosion
втрати = losses
поранені = wounded
загиблі = killed
полонений = prisoner
розвідка = reconnaissance / intelligence
спостереження = observation
координати = coordinates
квадрат = grid square
азимут = bearing
дальність = range
висота = altitude / height
швидкість = speed
курс = course / heading
напрямок = direction
виконувати = to carry out
відбій = stand down / all clear
обстріл = shelling
укриття = shelter

# ── weather and measurement ───────────────────────────────────────────────
погода = weather
вітер = wind
дощ = rain
сніг = snow
туман = fog
хмарно = cloudy
ясно = clear
температура = temperature
тиск = pressure
градус|градусів = degree(s)
мороз = frost
тепло = warm
холодно = cold
буря = storm
гроза = thunderstorm
видимість = visibility
метр|метрів = metre(s)
кілометр|кілометрів = kilometre(s)
відсоток = per cent

# ── places and directions ─────────────────────────────────────────────────
північ = north
південь = south
схід = east
захід = west
північний = northern
південний = southern
східний = eastern
західний = western
місто = city
село = village
область = region / oblast
річка = river
море = sea
озеро = lake
гора = mountain
ліс = forest
дорога = road
міст = bridge
вулиця = street
аеропорт = airport
вокзал = station (rail)
київ = Kyiv
україна = Ukraine
росія = Russia
білорусь = Belarus
крим = Crimea
донецьк = Donetsk
харків = Kharkiv
одеса = Odesa
львів = Lviv
дніпро = Dnipro
запоріжжя = Zaporizhzhia

# ── people and general nouns ──────────────────────────────────────────────
людина = person
люди = people
прізвище = surname
жінка = woman
чоловік = man / husband
дитина = child
родина = family
будинок = house / building
робота = work
школа = school
лікарня = hospital
вода = water
хліб = bread
гроші = money
машина = car / machine
потяг = train
документ = document
список = list
лист = letter
книга = book
країна = country
народ = people / nation
влада = authorities
уряд = government
президент = president
міністр = minister
армія = army
флот = navy
поліція = police
громадяни = citizens
новини = news
газета = newspaper
телебачення = television

# ── verbs ─────────────────────────────────────────────────────────────────
бути = to be
є = there is
був|була|було|були = was / were
буде|будуть = will be
йти|йде = to go / is going
їхати = to travel
прибути|прибув = to arrive / arrived
вийти = to leave / go out
почати|почав = to begin / began
починаю = I am beginning
закінчити = to finish
робити = to do
знати = to know
бачити = to see
говорити = to speak
сказати = to say
дати = to give
взяти = to take
працювати = to work
чекати = to wait
відповісти = to answer
повідомити = to report
доповісти = to report (to a superior)
виконати = to carry out
отримати = to receive
надіслати = to send
перейти = to cross / switch
зупинити = to stop
продовжувати = to continue
підтвердити = to confirm
скасувати = to cancel
перевірити = to check
знайти = to find
шукати = to search
допомогти = to help
потрібно = it is necessary
можна = it is possible / may
повинен = must
знаходиться = is located

# ── function words ────────────────────────────────────────────────────────
і|й = and
або = or
але = but
не = not
ні = no
так = yes / so
в|у = in / into
на = on / to
з|із = with / from
до = to / until
по = along / by
за = behind / for
під = under
над = above
при = at / during
для = for
про = about
від = from
після = after
перед = before
між = between
через = through / because of
без = without
що = what / that
хто = who
де = where
куди = where to
коли = when
як = how / as
чому = why
скільки = how many
який = which
цей|ця|це = this
той|та|те = that
всі = all / everyone
все = everything
багато = many
мало = few
інший = other
новий = new
старий = old
великий = large
малий = small
добрий = good
поганий = bad
ми = we
ви = you (plural / formal)
вони = they
я = I
ти = you (singular)
він = he
вона = she
воно = it
наш = our
ваш = your
його = his / its
її = her
їх|їхній = their
свій = one's own
`;

export const RU_DICT = parseDict(RU_SOURCE);
export const UK_DICT = parseDict(UK_SOURCE);

/**
 * Set phrases, matched before single words. Shortwave traffic is formulaic, so
 * these carry more meaning than the sum of their words.
 */
export interface PhraseEntry {
  ru?: string;
  uk?: string;
  en: string;
}

export const PHRASES: PhraseEntry[] = [
  { ru: 'как меня слышите', uk: 'як мене чути', en: 'how do you read me?' },
  { ru: 'слышу вас хорошо', uk: 'чую вас добре', en: 'I read you well' },
  { ru: 'слышу вас плохо', uk: 'чую вас погано', en: 'I read you poorly' },
  { ru: 'как слышно', en: 'how do you hear me?' },
  { ru: 'прошу ответить', uk: 'прошу відповісти', en: 'please answer' },
  { ru: 'перехожу на приём', uk: 'переходжу на прийом', en: 'going over to receive' },
  { ru: 'конец связи', uk: 'кінець звʼязку', en: 'end of contact' },
  { ru: 'конец передачи', uk: 'кінець передачі', en: 'end of transmission' },
  { ru: 'начинаю передачу', uk: 'починаю передачу', en: 'beginning transmission' },
  { ru: 'внимание всем', uk: 'увага всім', en: 'attention all stations' },
  { ru: 'прошу подтвердить', uk: 'прошу підтвердити', en: 'please confirm' },
  { ru: 'подтверждаю приём', en: 'receipt confirmed' },
  { ru: 'повторяю по буквам', en: 'I spell' },
  { ru: 'работает радиостанция', en: 'this radio station is transmitting' },
  { ru: 'говорит москва', en: 'this is Moscow speaking' },
  { ru: 'московское время', en: 'Moscow time' },
  { ru: 'сигнал точного времени', en: 'exact time signal' },
  { ru: 'сигнал бедствия', uk: 'сигнал лиха', en: 'distress signal' },
  { ru: 'прошу помощи', uk: 'прошу допомоги', en: 'requesting assistance' },
  { ru: 'срочное сообщение', uk: 'термінове повідомлення', en: 'urgent message' },
  { ru: 'боевая готовность', uk: 'бойова готовність', en: 'combat readiness' },
  { ru: 'личный состав', en: 'personnel' },
  { ru: 'подводная лодка', uk: 'підводний човен', en: 'submarine' },
  { ru: 'железная дорога', uk: 'залізниця', en: 'railway' },
  { ru: 'воздушная тревога', uk: 'повітряна тривога', en: 'air raid alert' },
  { ru: 'прошу разрешения', uk: 'прошу дозволу', en: 'requesting permission' },
  { ru: 'приказ выполнен', uk: 'наказ виконано', en: 'order carried out' },
  { ru: 'задача выполнена', uk: 'завдання виконано', en: 'task complete' },
  { ru: 'вас понял', uk: 'вас зрозумів', en: 'understood / roger' },
  { ru: 'не понял', uk: 'не зрозумів', en: 'did not understand / say again' },
  { ru: 'оставайтесь на связи', uk: 'залишайтеся на звʼязку', en: 'stay in contact' },
  { ru: 'запасная частота', uk: 'запасна частота', en: 'reserve frequency' },
  { ru: 'прогноз погоды', uk: 'прогноз погоди', en: 'weather forecast' },
  { ru: 'сводка погоды', en: 'weather bulletin' },
  { ru: 'в районе', uk: 'в районі', en: 'in the area of' },
  { ru: 'по данным', en: 'according to' },
  { ru: 'в эфире', en: 'on the air' },
];

/** Spoken digits, as numbers stations read them. */
export const DIGITS: Record<string, Record<string, string | undefined>> = {
  ru: {
    'ноль': '0', 'нуль': '0', 'один': '1', 'одна': '1', 'два': '2', 'две': '2',
    'три': '3', 'четыре': '4', 'пять': '5', 'шесть': '6', 'семь': '7',
    'восемь': '8', 'девять': '9',
  },
  uk: {
    'нуль': '0', 'один': '1', 'одна': '1', 'два': '2', 'дві': '2', 'три': '3',
    'чотири': '4', "п'ять": '5', 'пять': '5', 'шість': '6', 'сім': '7',
    'вісім': '8', "дев'ять": '9', 'девять': '9',
  },
};

/** Radio spelling alphabets, as operators use them on the air. */
export const PHONETIC_RU: [string, string, string][] = [
  ['А', 'Анна', 'Anna'], ['Б', 'Борис', 'Boris'], ['В', 'Василий', 'Vasiliy'],
  ['Г', 'Григорий', 'Grigoriy'], ['Д', 'Дмитрий', 'Dmitriy'], ['Е', 'Елена', 'Yelena'],
  ['Ж', 'Женя', 'Zhenya'], ['З', 'Зинаида', 'Zinaida'], ['И', 'Иван', 'Ivan'],
  ['Й', 'Иван краткий', 'Ivan kratkiy'], ['К', 'Константин', 'Konstantin'],
  ['Л', 'Леонид', 'Leonid'], ['М', 'Михаил', 'Mikhail'], ['Н', 'Николай', 'Nikolay'],
  ['О', 'Ольга', 'Olga'], ['П', 'Павел', 'Pavel'], ['Р', 'Роман', 'Roman'],
  ['С', 'Семён', 'Semyon'], ['Т', 'Татьяна', 'Tatyana'], ['У', 'Ульяна', 'Ulyana'],
  ['Ф', 'Фёдор', 'Fyodor'], ['Х', 'Харитон', 'Khariton'], ['Ц', 'Цапля', 'Tsaplya'],
  ['Ч', 'Человек', 'Chelovek'], ['Ш', 'Шура', 'Shura'], ['Щ', 'Щука', 'Shchuka'],
  ['Ъ', 'Твёрдый знак', 'Tvyordyy znak'], ['Ы', 'Еры', 'Yery'],
  ['Ь', 'Мягкий знак', 'Myagkiy znak'], ['Э', 'Эхо', 'Ekho'], ['Ю', 'Юрий', 'Yuriy'],
  ['Я', 'Яков', 'Yakov'],
];

export const PHONETIC_UK: [string, string, string][] = [
  ['А', 'Андрій', 'Andriy'], ['Б', 'Богдан', 'Bohdan'], ['В', 'Василь', 'Vasyl'],
  ['Г', 'Галина', 'Halyna'], ['Ґ', 'Ґанок', 'Ganok'], ['Д', 'Дмитро', 'Dmytro'],
  ['Е', 'Еней', 'Eney'], ['Є', 'Європа', 'Yevropa'], ['Ж', 'Жанна', 'Zhanna'],
  ['З', 'Зоя', 'Zoya'], ['И', 'Ирій', 'Yriy'], ['І', 'Іван', 'Ivan'],
  ['Ї', 'Їжак', 'Yizhak'], ['Й', 'Йосип', 'Yosyp'], ['К', 'Київ', 'Kyiv'],
  ['Л', 'Левко', 'Levko'], ['М', 'Марія', 'Mariya'], ['Н', 'Наталка', 'Natalka'],
  ['О', 'Олег', 'Oleh'], ['П', 'Павло', 'Pavlo'], ['Р', 'Роман', 'Roman'],
  ['С', 'Степан', 'Stepan'], ['Т', 'Тарас', 'Taras'], ['У', 'Україна', 'Ukraina'],
  ['Ф', 'Федір', 'Fedir'], ['Х', 'Христина', 'Khrystyna'], ['Ц', 'Цукор', 'Tsukor'],
  ['Ч', 'Чумак', 'Chumak'], ['Ш', 'Шура', 'Shura'], ['Щ', 'Щука', 'Shchuka'],
  ['Ю', 'Юрій', 'Yuriy'], ['Я', 'Яків', 'Yakiv'],
];

/** Transliteration, roughly BGN/PCGN — readable rather than reversible. */
export const TRANSLIT_RU: Record<string, string | undefined> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
  'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
  'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
  'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
};

export const TRANSLIT_UK: Record<string, string | undefined> = {
  ...TRANSLIT_RU,
  'г': 'h', 'ґ': 'g', 'и': 'y', 'і': 'i', 'ї': 'yi', 'є': 'ye', 'е': 'e',
};

/**
 * Suffixes stripped, longest first, when a word is not in the dictionary.
 * Both languages inflect heavily; the gloss for a stem is far more useful than
 * no gloss at all, and the original word is always shown beside it.
 */
export const RU_SUFFIXES = [
  'ованными', 'ованного', 'ирующий', 'ующего', 'ующий', 'явшего', 'ившего',
  'ого', 'его', 'ому', 'ему', 'ими', 'ыми', 'ами', 'ями', 'ешь', 'ишь',
  'ете', 'ите', 'ует', 'ую', 'юю', 'ая', 'яя', 'ое', 'ые', 'ых', 'ом', 'ем',
  'ах', 'ях', 'ов', 'ев', 'ей', 'ий', 'ый', 'ют', 'ут', 'ат', 'ят', 'ал',
  'ял', 'ил', 'ла', 'ло', 'ли', 'ть', 'ся', 'сь',
  'а', 'я', 'ы', 'и', 'у', 'ю', 'е', 'о', 'й', 'ь',
];

export const UK_SUFFIXES = [
  'ованими', 'уючого', 'уючий', 'івши', 'івся',
  'ого', 'ому', 'ими', 'има', 'ами', 'ями', 'ете', 'ите', 'ують', 'ати',
  'ити', 'ути', 'ать', 'ять', 'ах', 'ях', 'ів', 'ей', 'ий', 'ій', 'ою',
  'ею', 'еш', 'иш', 'ла', 'ло', 'ли', 'ся', 'сь',
  'а', 'я', 'и', 'і', 'у', 'ю', 'е', 'о', 'й', 'ь',
];
