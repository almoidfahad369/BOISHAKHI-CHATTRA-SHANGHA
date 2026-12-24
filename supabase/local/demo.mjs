// Fictional demo data for the local preview. It is never loaded into the hosted database.
import sharp from 'sharp'
import { asRole, createAuthUser } from './engine.mjs'

export const DEMO_PASSWORD = 'demo12345'
const FIRST = [['আরিফ', 'Arif'], ['সাকিল', 'Shakil'], ['রাকিব', 'Rakib'], ['তানভীর', 'Tanvir'], ['নাঈম', 'Nayeem'], ['মেহেদী', 'Mehedi'], ['ইমরান', 'Imran'], ['জাহিদ', 'Jahid'], ['সোহেল', 'Sohel'], ['রাসেল', 'Rasel'], ['ফাহিম', 'Fahim'], ['আশিক', 'Ashik'], ['মাসুদ', 'Masud'], ['রুবেল', 'Rubel'], ['শান্ত', 'Shanto'], ['হাসান', 'Hasan']]
const LAST = [['হোসেন', 'Hossain'], ['মিয়া', 'Mia'], ['আহমেদ', 'Ahmed'], ['ইসলাম', 'Islam'], ['সরকার', 'Sarkar'], ['তালুকদার', 'Talukder']]
const nameAt = (i) => { const f = FIRST[i % FIRST.length]; const l = LAST[(i * 5 + Math.floor(i / 16)) % LAST.length]; return [`${f[0]} ${l[0]}`, `${f[1]} ${l[1]}`] }

export async function seedDemo(db) {
  let seed = 20261223
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
  const pick = (list) => list[Math.floor(rnd() * list.length)]
  const raw = async (sql, args = []) => (await db.query(sql, args)).rows
  const one = async (sql, args) => (await raw(sql, args))[0]

  // ---------- staff ----------
  const users = {}
  for (const [key, label] of Object.entries({ super_admin: 'ডেমো সুপার অ্যাডমিন', executive_admin: 'ডেমো এক্সিকিউটিভ', sports_admin: 'ডেমো স্পোর্টস', tournament_admin: 'ডেমো টুর্নামেন্ট', finance_admin: 'ডেমো ফাইন্যান্স', member_admin: 'ডেমো মেম্বার অ্যাডমিন', content_admin: 'ডেমো কনটেন্ট', bpl_admin: 'ডেমো BPL অ্যাডমিন', match_scorer: 'ডেমো স্কোরার' })) {
    const u = await createAuthUser(db, { email: `${key.replace(/_admin|match_/, '')}@demo.local`, password: DEMO_PASSWORD, user_metadata: { full_name: label, contact_email: `${key.replace(/_admin|match_/, '')}@demo.local` } })
    users[key] = u.id
    await raw('insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [u.id, key])
  }
  const admin = (sql, args = []) => asRole(db, 'authenticated', users.super_admin, async (tx) => (await tx.query(sql, args)).rows)

  // ---------- placeholder images ----------
  const put = (bucket, name, data) => raw("insert into storage.objects (bucket_id, name, mime, data) values ($1, $2, 'image/jpeg', $3)", [bucket, name, data])
  const portrait = (bg) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600"><rect width="480" height="600" fill="${bg}"/><circle cx="240" cy="235" r="98" fill="#fff" opacity=".85"/><path d="M50 600c0-130 85-215 190-215s190 85 190 215z" fill="#fff" opacity=".85"/></svg>`)).jpeg({ quality: 80 }).toBuffer()
  const portraits = await Promise.all(['#3f7a55', '#8a4b3b', '#46617a', '#8b6b2c'].map(portrait))
  const document = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="570"><rect width="900" height="570" rx="24" fill="#e9efe8"/><rect x="60" y="130" width="210" height="260" fill="#b9c8bb"/><g fill="#9fb0a2"><rect x="310" y="140" width="460" height="26"/><rect x="310" y="200" width="380" height="26"/><rect x="310" y="260" width="420" height="26"/><rect x="60" y="450" width="780" height="30"/></g><text x="450" y="80" font-family="sans-serif" font-size="34" text-anchor="middle" fill="#7a2e2e">DEMO DOCUMENT</text></svg>')).jpeg().toBuffer()

  // ---------- members ----------
  const areas = await raw('select id, name_bn, name_en, is_other from areas order by sort_order')
  const professions = ['ছাত্র', 'ব্যবসায়ী', 'শিক্ষক', 'কৃষক', 'চাকরিজীবী']
  const members = []
  for (let i = 0; i < 34; i++) {
    const [bn, en] = nameAt(i); const mobile = `017000000${String(i).padStart(2, '0')}`; const area = i === 31 ? areas[9] : areas[Math.floor(rnd() * rnd() * 9)]
    const u = await createAuthUser(db, { email: `${mobile}@members.bcs.internal`, password: DEMO_PASSWORD, user_metadata: { full_name: bn, mobile } })
    await put('member-docs', `${u.id}/photo.jpg`, portraits[i % 4]); if (i > 27) await put('member-docs', `${u.id}/proof.jpg`, document)
    const r = await one('select submit_membership_application($1::jsonb) as r', [JSON.stringify({ user_id: u.id, area_id: area.id, custom_locality: area.is_other ? 'নারান্দিয়া' : null, full_name_bn: bn, full_name_en: en, father_name: `মোঃ ${LAST[i % 6][0]}`, mother_name: 'মোছাঃ বেগম', mobile, dob: `${1994 + (i % 13)}-0${1 + (i % 9)}-15`, blood_group: pick(['A+', 'B+', 'O+', 'AB+', 'O-']), photo_url: `member-docs/${u.id}/photo.jpg`, nid_or_birth_cert_url: i > 27 ? `member-docs/${u.id}/proof.jpg` : null, full_address: `${area.is_other ? 'নারান্দিয়া' : area.name_bn}, পূর্বধলা, নেত্রকোনা`, profession: professions[i % 5], membership_type: ['player', 'both', 'general'][i % 3] })])
    members.push({ id: r.r.id, user: u.id, bn, en })
    if (i < 27) { await admin('select verify_member_area($1, $2)', [r.r.id, 'স্থানীয় কমিটি নিশ্চিত করেছে']); await admin('select approve_member($1)', [r.r.id]) }
  }
  await admin('select verify_member_area($1)', [members[28].id])
  await admin('select reject_member($1, $2)', [members[33].id, 'ঠিকানার প্রমাণ অস্পষ্ট, আবার ছবি দিন'])
  await db.exec("select set_config('app.workflow', 'on', false)")
  for (let i = 0; i < 27; i++) await raw("update members set joined_date = (date '2026-02-05' + $1::int) where id = $2", [Math.floor(i * 11.6), members[i].id])
  await db.exec("select set_config('app.workflow', '', false)")
  await raw("insert into member_change_requests (member_id, changes, reason) values ($1, $2, 'নতুন বাসায় উঠেছি')", [members[4].id, JSON.stringify({ area_id: areas[7].id, full_address: 'কলেজ রোড, পূর্বধলা, নেত্রকোনা' })])

  // ---------- committee ----------
  const term = await one("insert into committee_terms (name_bn, name_en, start_date, end_date, is_current) values ('২০২৬-২০২৭ মেয়াদ', '2026-2027 term', '2026-01-01', '2027-12-31', true) returning id")
  const positions = await raw("select p.id, c.kind, p.rank from committee_positions p join committees c on c.id = p.committee_id order by c.sort_order, p.rank")
  for (const [i, p] of positions.entries()) await raw('insert into committee_assignments (term_id, position_id, member_id) values ($1, $2, $3)', [term.id, p.id, members[(p.kind === 'executive' ? i : i * 3) % 27].id])

  // ---------- content ----------
  await raw(`insert into notices (title_bn, title_en, body_bn, body_en, category, audience, is_pinned, published_at) values
    ('প্রিমিয়ার লিগের খেলা বিকেল ৩টায় শুরু', 'Premier League matches start at 3 pm', 'সব দলকে ম্যাচের ৪৫ মিনিট আগে মাঠে উপস্থিত থাকতে হবে।', 'All teams must report to the ground 45 minutes before the match.', 'tournament', 'public', true, now() - interval '1 day'),
    ('ডিসেম্বরের চাঁদা জমার শেষ তারিখ ৩১ ডিসেম্বর', 'December fees are due by 31 December', 'কোষাধ্যক্ষের কাছে নগদ বা বিকাশে জমা দিন।', 'Pay the Treasurer in cash or by bKash.', 'fee', 'members', false, now() - interval '3 day'),
    ('কার্যনির্বাহী কমিটির সভা ২৭ ডিসেম্বর', 'Executive committee meeting on 27 December', 'বিষয়: ২০২৭ সালের ক্রীড়া ক্যালেন্ডার।', 'Agenda: the 2027 sports calendar.', 'meeting', 'public', false, now() - interval '4 day'),
    ('ব্যাডমিন্টন ড্র প্রকাশ', 'Badminton draw published', 'দ্বৈত প্রতিযোগিতার ড্র টুর্নামেন্ট পাতায় দেখুন।', 'See the doubles draw on the tournament page.', 'tournament', 'public', false, now() - interval '6 day')`)
  await raw(`insert into news (title_bn, title_en, summary_bn, summary_en, body_bn, body_en, published_at) values
    ('প্রিমিয়ার লিগে টানা উত্তেজনা, তিন ম্যাচ শেষে শীর্ষে লড়াই', 'Premier League stays tight after three matches', 'চার দলের লিগে পয়েন্ট টেবিলের শীর্ষস্থান এখনো খোলা।', 'The top spot is still open in the four-team league.', 'গ্রুপ পর্বের অর্ধেক ম্যাচ শেষ। বাকি ম্যাচগুলোর ফলেই ঠিক হবে ফাইনালের দুই দল।', 'Half of the group stage is complete. The remaining matches decide the two finalists.', now() - interval '1 day'),
    ('সদস্য নিবন্ধন এখন অনলাইনে', 'Membership registration is now online', 'মোবাইল থেকেই আবেদন করুন, অবস্থাও দেখুন।', 'Apply and track your application from a phone.', 'আবেদন জমা দিলে এলাকা যাচাই, এরপর কমিটির অনুমোদন। অনুমোদনের পর ডিজিটাল কার্ড পাওয়া যাবে।', 'After you apply, your area is verified and the committee approves. A digital card follows.', now() - interval '5 day'),
    ('শীতকালীন নিলামের খেলোয়াড় তালিকা চূড়ান্ত', 'Winter auction player list finalised', 'চার ক্যাটাগরিতে ২৪ জন খেলোয়াড়।', 'Twenty-four players in four categories.', 'এ, বি, সি ও আনক্যাপড ক্যাটাগরিতে ভিত্তিমূল্য নির্ধারণ করা হয়েছে।', 'Base prices are set for categories A, B, C and Uncapped.', now() - interval '8 day')`)
  const events = await raw(`insert into events (title_bn, title_en, body_bn, kind, audience, location_bn, location_en, starts_at) values
    ('সাধারণ সভা', 'General meeting', 'সব সদস্যের উপস্থিতি কাম্য।', 'meeting', 'members', 'ক্লাব কার্যালয়', 'Club office', now() - interval '9 day'),
    ('ক্রিকেট অনুশীলন', 'Cricket practice', 'নেট অনুশীলন ও ফিল্ডিং।', 'practice', 'members', 'স্কুল মাঠ', 'School ground', now() + interval '2 day'),
    ('বিজয়ী দলের সংবর্ধনা', 'Reception for the champions', 'পুরস্কার বিতরণ ও সাংস্কৃতিক সন্ধ্যা।', 'ceremony', 'public', 'বালিকা বিদ্যালয় রোড', 'Girls School Road', now() + interval '12 day'),
    ('পহেলা বৈশাখ উদযাপন', 'Pohela Boishakh celebration', 'শোভাযাত্রা ও প্রীতি ম্যাচ।', 'event', 'public', 'পূর্বধলা', 'Purbadhala', '2027-04-14 08:00+06') returning id`)
  await raw(`insert into events (title_bn, title_en, kind, audience, committee_id, location_bn, location_en, starts_at) select 'কার্যনির্বাহী সভা', 'Executive meeting', 'meeting', 'committee', id, 'ক্লাব কার্যালয়', 'Club office', now() + interval '4 day' from committees where key = 'executive'`)
  for (let i = 0; i < 27; i++) await raw('insert into attendance_records (event_id, member_id, status) values ($1, $2, $3)', [events[0].id, members[i].id, pick(['present', 'present', 'present', 'late', 'absent', 'excused'])])
  await raw("insert into feedback (member_id, kind, subject, body) values ($1, 'suggestion', 'মাঠে আলোর ব্যবস্থা', 'সন্ধ্যার অনুশীলনের জন্য আরও দুটি ফ্লাডলাইট দরকার।'), ($2, 'complaint', 'অনুশীলনের সময়সূচি', 'সময় পরিবর্তন হলে আগে জানালে ভালো হয়।')", [members[0].id, members[2].id])

  // ---------- finance ----------
  const [plan] = await admin("insert into fee_plans (name_bn, name_en, amount, frequency) values ('মাসিক চাঁদা', 'Monthly fee', 100, 'monthly') returning id")
  for (const [period, due] of [['2026-10', '2026-10-31'], ['2026-11', '2026-11-30'], ['2026-12', '2026-12-31']]) await admin('select generate_member_fees($1, $2, $3)', [plan.id, period, due])
  for (const f of await raw('select id, member_id, period from member_fees order by period, id')) if (rnd() < (f.period === '2026-12' ? 0.35 : 0.8)) await admin("insert into finance_transactions (kind, category, amount, member_id, member_fee_id, method, occurred_on) values ('income', 'member_fee', 100, $1, $2, $3, $4)", [f.member_id, f.id, pick(['cash', 'bkash', 'nagad']), `${f.period}-1${Math.floor(rnd() * 9)}`])
  const [sponsor] = await admin("insert into sponsors (name, contact_name) values ('ডেমো স্পনসর ট্রেডার্স', 'ডেমো') returning id")

  // ---------- cricket league with real ball-by-ball data ----------
  const venue = await one("insert into venues (name_bn, name_en, address) values ('পূর্বধলা স্কুল মাঠ', 'Purbadhala School Ground', 'বালিকা বিদ্যালয় রোড') returning id")
  const TEAMS = [['পূর্বধলা টাইগার্স', 'Purbadhala Tigers', 'PT', '#0B6E2E'], ['স্টেশন স্ট্রাইকার্স', 'Station Strikers', 'SS', '#D90429'], ['রাজপাড়া রাইডার্স', 'Rajpara Riders', 'RR', '#1D4E89'], ['কলেজ রোড কিংস', 'College Road Kings', 'CK', '#B7791F']]
  const ROLES = ['batsman', 'batsman', 'wicket_keeper', 'batsman', 'all_rounder', 'all_rounder', 'all_rounder', 'bowler', 'bowler', 'bowler', 'bowler']
  const addTeams = async (t, list = TEAMS) => { const out = []; for (const [bn, en, short, color] of list) out.push((await admin('insert into teams (tournament_id, name_bn, name_en, short_name, color, owner_name) values ($1, $2, $3, $4, $5, $6) returning id', [t, bn, en, short, color, 'ডেমো মালিক']))[0].id); return out }

  async function league(row) {
    const [t] = await admin(`insert into tournaments (sport_key, name_bn, name_en, year, format, status, start_date, end_date, venue_id, budget_cap, overs_per_innings, description_bn, description_en)
      values ('cricket', $1, $2, $3, 't20_auction', 'ongoing', $4, $5, $6, 50000, 8, 'চার দলের নিলামভিত্তিক ক্রিকেট লিগ।', 'A four-team auction-based cricket league.') returning id`, [row.bn, row.en, row.year, row.start, row.end, venue.id])
    const teams = await addTeams(t.id); const squads = {}
    for (const [k, team] of teams.entries()) {
      squads[team] = []
      for (let i = 0; i < 11; i++) {
        const n = k * 11 + i + (row.offset ?? 0); const m = row.members ? members[n] : null; const [bn, en] = nameAt(n); const category = ['A', 'B', 'C', 'Uncapped'][i % 4]
        const [p] = await admin("insert into tournament_players (tournament_id, member_id, name_bn, name_en, category, role, base_price, sold_price, team_id, status) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'sold') returning id", [t.id, n < 27 ? m?.id ?? null : null, bn, en, category, ROLES[i], [4000, 2500, 1500, 1000][i % 4], [4000, 2500, 1500, 1000][i % 4] + 500 * Math.floor(rnd() * 6), team])
        squads[team].push(p.id)
      }
    }
    return { id: t.id, teams, squads }
  }

  async function play(L, a, b, { stage = 'group', no, when, stopAfter }) {
    const [m] = await admin('insert into matches (tournament_id, stage, match_no, team_a_id, team_b_id, scheduled_at, venue_id) values ($1, $2, $3, $4, $5, $6, $7) returning id', [L.id, stage, no, a, b, when, venue.id])
    if (stopAfter === 0) return m.id
    await admin("select start_match($1, $2, 'bat')", [m.id, a])
    let balls = 0
    for (const [bat, bowl] of [[a, b], [b, a]]) {
      const order = L.squads[bat]; const attack = L.squads[bowl].slice(5); let next = 2
      const [{ id: inn }] = await admin('select start_innings($1, $2, $3, $4, $5) as id', [m.id, bat, order[0], order[1], attack[0]])
      for (;;) {
        const s = await one('select * from innings where id = $1', [inn])
        if (s.is_closed) break
        if (!s.bowler_id) { await admin('select set_crease($1, $2, $3, $4)', [inn, s.striker_id, s.non_striker_id, attack[(s.legal_balls / 6) % 5]]); continue }
        if (stopAfter && balls >= stopAfter) return m.id
        balls++
        const r = rnd()
        if (r < 0.05) await admin("select record_ball($1, 0, 'wide', 0)", [inn])
        else if (r < 0.065) await admin("select record_ball($1, 1, 'noball', 0)", [inn])
        else if (r < 0.085) await admin("select record_ball($1, 0, 'legbye', 1)", [inn])
        else if (r < 0.155) { const how = pick(['caught', 'bowled', 'caught', 'lbw', 'run_out']); await admin('select record_ball($1, 0, null, 0, $2, null, $3, $4)', [inn, how, ['caught', 'run_out'].includes(how) ? pick(L.squads[bowl]) : null, order[next++] ?? null]) }
        else await admin('select record_ball($1, $2)', [inn, pick([0, 0, 1, 1, 1, 1, 2, 2, 4, 4, 6])])
      }
    }
    const best = await one('select c.player_id from batting_card c join matches m on m.id = c.match_id join tournament_players p on p.id = c.player_id where c.match_id = $1 and p.team_id = coalesce(m.winner_team_id, p.team_id) order by c.runs desc limit 1', [m.id])
    await admin('select set_man_of_match($1, $2)', [m.id, best.player_id])
    return m.id
  }

  const past = await league({ bn: 'বৈশাখী প্রিমিয়ার লিগ ২০২৫', en: 'Boishakhi Premier League 2025', year: 2025, start: '2025-12-05', end: '2025-12-20', offset: 20 })
  let n = 1
  for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]]) await play(past, past.teams[a], past.teams[b], { no: n, when: `2025-12-${String(4 + n++ * 2).padStart(2, '0')} 15:00+06` })
  const table = await raw('select team_id from points_table where tournament_id = $1 order by points desc, nrr desc', [past.id])
  const finalId = await play(past, table[0].team_id, table[1].team_id, { stage: 'final', no: 7, when: '2025-12-20 15:00+06' })
  if (!(await one('select winner_team_id from matches where id = $1', [finalId])).winner_team_id) await admin("select set_match_result($1, 'completed', $2, 'tie')", [finalId, table[0].team_id])
  await raw('update tournaments set best_player_id = (select player_id from player_stats where tournament_id = $1 order by runs desc limit 1) where id = $1', [past.id])

  const now = await league({ bn: 'বৈশাখী প্রিমিয়ার লিগ ২০২৬', en: 'Boishakhi Premier League 2026', year: 2026, start: '2026-12-18', end: '2026-12-30', members: true })
  const T = now.teams
  await play(now, T[0], T[1], { no: 1, when: '2026-12-18 15:00+06' }); await play(now, T[2], T[3], { no: 2, when: '2026-12-19 15:00+06' }); await play(now, T[0], T[2], { no: 3, when: '2026-12-20 15:00+06' })
  await play(now, T[1], T[3], { no: 4, when: '2026-12-23 13:00+06', stopAfter: 78 })
  await play(now, T[0], T[3], { no: 5, when: '2026-12-25 15:00+06', stopAfter: 0 }); await play(now, T[1], T[2], { no: 6, when: '2026-12-26 15:00+06', stopAfter: 0 })
  await admin("insert into finance_transactions (kind, category, amount, sponsor_id, tournament_id, method, occurred_on) values ('income', 'sponsorship', 40000, $1, $2, 'bank', '2026-12-10')", [sponsor.id, now.id])
  await admin("insert into finance_transactions (kind, category, amount, party_name, tournament_id, occurred_on, description) values ('expense', 'equipment', 12500, 'ডেমো স্পোর্টস', $1, '2026-12-12', 'বল, স্টাম্প ও নেট'), ('expense', 'venue', 6000, 'ডেমো ডেকোরেটর', $1, '2026-12-16', 'মাঠ প্রস্তুতি'), ('expense', 'food', 4200, '', $1, '2026-12-18', 'দলের নাস্তা'), ('expense', 'transport', 1800, '', null, '2026-11-08', 'যাতায়াত'), ('income', 'donation', 5000, 'শুভাকাঙ্ক্ষী', null, '2026-10-05', '')", [now.id])

  // ---------- open auction ----------
  const [auction] = await admin("insert into tournaments (sport_key, name_bn, name_en, year, format, status, start_date, end_date, auction_at, venue_id, budget_cap, bid_increment, bid_seconds, squad_max, description_bn, description_en) values ('cricket', 'শীতকালীন নিলাম কাপ ২০২৭', 'Winter Auction Cup 2027', 2027, 't20_auction', 'auction', '2027-01-15', '2027-01-30', now(), $1, 30000, 500, 60, 8, 'চার দল, ২৪ খেলোয়াড়, উন্মুক্ত নিলাম।', 'Four teams, 24 players, open auction.') returning id", [venue.id])
  const at = await addTeams(auction.id); const pool = []
  for (let i = 0; i < 24; i++) { const [bn, en] = nameAt(i + 5); const c = Math.floor(i / 6); pool.push((await admin("insert into tournament_players (tournament_id, member_id, name_bn, name_en, category, role, base_price, status, batting_style, bowling_style, career_note) values ($1, $2, $3, $4, $5, $6, $7, 'available', $8, $9, $10) returning id", [auction.id, i < 20 ? members[i + 5].id : null, bn, en, ['A', 'B', 'C', 'Uncapped'][c], ROLES[(i * 4) % 11], [4000, 2500, 1500, 1000][c], pick(['ডানহাতি', 'বাঁহাতি']), pick(['ডানহাতি মিডিয়াম', 'অফ স্পিন', 'লেগ স্পিন', '']), `${10 + i} ম্যাচ`]))[0].id) }
  await raw('update teams set owner_user_id = $1 where id = $2', [members[0].user, at[0]])
  for (let i = 0; i < 9; i++) {
    await admin('select auction_open_player($1, $2)', [auction.id, pool[i]])
    let price = i < 6 ? 4000 : 2500; const start = i % 4; const rounds = i === 7 ? 0 : i === 8 ? 3 : 1 + Math.floor(rnd() * 4)
    for (let r = 0; r < rounds; r++) { await admin('select place_bid($1, $2, $3)', [auction.id, at[(start + r) % 4], price]); price += 500 }
    if (i < 8) await admin('select auction_close_player($1, $2)', [auction.id, rounds > 0])
  }
  await admin("select auction_control($1, 'pause')", [auction.id])

  // ---------- badminton draw ----------
  const [bad] = await admin("insert into tournaments (sport_key, name_bn, name_en, year, format, status, start_date, end_date, venue_id) values ('badminton', 'শীতকালীন ব্যাডমিন্টন দ্বৈত ২০২৬', 'Winter Badminton Doubles 2026', 2026, 'doubles', 'ongoing', '2026-12-15', '2026-12-28', $1) returning id", [venue.id])
  const pairs = await addTeams(bad.id, Array.from({ length: 8 }, (_, i) => { const [x, xe] = nameAt(i * 2 + 1); const [y, ye] = nameAt(i * 2 + 2); return [`${x.split(' ')[0]} / ${y.split(' ')[0]}`, `${xe.split(' ')[0]} / ${ye.split(' ')[0]}`, `P${i + 1}`, ['#0B6E2E', '#D90429', '#1D4E89', '#B7791F'][i % 4]] }))
  const [bf] = await admin("insert into matches (tournament_id, stage, round, match_no, scheduled_at) values ($1, 'final', 3, 7, '2026-12-28 19:00+06') returning id", [bad.id]); const semis = []
  for (let i = 0; i < 2; i++) semis.push((await admin("insert into matches (tournament_id, stage, round, bracket_pos, match_no, next_match_id, next_slot, scheduled_at) values ($1, 'semi', 2, $2, $3, $4, $5, '2026-12-26 19:00+06') returning id", [bad.id, i, 5 + i, bf.id, 'ab'[i]]))[0].id)
  for (let i = 0; i < 4; i++) {
    const [q] = await admin("insert into matches (tournament_id, stage, round, bracket_pos, match_no, next_match_id, next_slot, team_a_id, team_b_id, scheduled_at) values ($1, 'quarter', 1, $2, $3, $4, $5, $6, $7, $8) returning id", [bad.id, i, i + 1, semis[i >> 1], 'ab'[i % 2], pairs[i * 2], pairs[i * 2 + 1], `2026-12-2${1 + (i >> 1)} 19:00+06`])
    if (i < 3) { await admin('select start_match($1)', [q.id]); await admin("select set_match_result($1, 'completed', $2, 'score', $3, $4, $5::jsonb)", [q.id, pairs[i * 2 + (i % 2)], i % 2 ? 1 : 2, i % 2 ? 2 : 0, JSON.stringify(i % 2 ? [{ a: 21, b: 17 }, { a: 18, b: 21 }, { a: 16, b: 21 }] : [{ a: 21, b: 15 }, { a: 21, b: 18 }])]) }
    else { await admin("select assign_match_scorer($1, $2, 'primary')", [q.id, users.match_scorer]); await admin('select start_match($1)', [q.id]); for (let n = 0; n < 31; n++) await admin('select match_record_event($1, $2::jsonb)', [q.id, JSON.stringify({ client_uuid: crypto.randomUUID(), kind: 'point', team_id: pairs[i * 2 + (rnd() < 0.6 ? 0 : 1)] })]) }
  }

  // ---------- football league ----------
  const [foot] = await admin("insert into tournaments (sport_key, name_bn, name_en, year, format, status, start_date, venue_id, points_win) values ('football', 'পূর্বধলা ফুটবল লিগ ২০২৬', 'Purbadhala Football League 2026', 2026, 'league', 'ongoing', '2026-11-20', $1, 3) returning id", [venue.id])
  const ft = await addTeams(foot.id, TEAMS.map(([b, e, s, c]) => [b.replace(/টাইগার্স|স্ট্রাইকার্স|রাইডার্স|কিংস/, 'একাদশ'), e.replace(/Tigers|Strikers|Riders|Kings/, 'XI'), s, c])); const fp = {}
  for (const [k, team] of ft.entries()) { fp[team] = []; for (let i = 0; i < 5; i++) { const [bn, en] = nameAt(k * 7 + i + 3); fp[team].push((await admin("insert into tournament_players (tournament_id, name_bn, name_en, role, team_id, status, jersey_no) values ($1, $2, $3, $4, $5, 'sold', $6) returning id", [foot.id, bn, en, i ? 'player' : 'goalkeeper', team, i + 1]))[0].id) } }
  for (const [i, [a, b, ga, gb]] of [[0, 1, 2, 1], [2, 3, 0, 0], [0, 2, 1, 3], [1, 3, null, null]].entries()) {
    const [m] = await admin('insert into matches (tournament_id, match_no, team_a_id, team_b_id, scheduled_at, venue_id) values ($1, $2, $3, $4, $5, $6) returning id', [foot.id, i + 1, ft[a], ft[b], `2026-12-${i < 3 ? 10 + i * 3 : 29} 16:00+06`, venue.id])
    if (ga === null) { await admin("select assign_match_scorer($1, $2, 'primary')", [m.id, users.match_scorer]); continue }
    await admin('select start_match($1)', [m.id])
    const event = (e) => admin('select match_record_event($1, $2::jsonb)', [m.id, JSON.stringify({ client_uuid: crypto.randomUUID(), ...e })])
    await event({ kind: 'period_start' })
    for (const [team, goals] of [[ft[a], ga], [ft[b], gb]]) for (let g = 0; g < goals; g++) await event({ kind: 'goal', team_id: team, player_id: fp[team][1 + Math.floor(rnd() * 4)], minute: 5 + Math.floor(rnd() * 40) })
    await event({ kind: 'period_end' }); await event({ kind: 'period_start' }); await event({ kind: 'period_end' })
    await admin("select set_match_result($1, 'completed', $2, $3)", [m.id, ga === gb ? null : ga > gb ? ft[a] : ft[b], ga === gb ? 'draw' : 'score'])
  }
  await admin("insert into tournaments (sport_key, name_bn, name_en, year, format, status, start_date, registration_deadline, venue_id, budget_cap, description_bn, description_en) values ('cricket', 'বৈশাখী টি-টেন কাপ ২০২৭', 'Boishakhi T10 Cup 2027', 2027, 'league', 'registration', '2027-04-14', '2027-03-31 23:59+06', $1, 0, 'খেলোয়াড় নিবন্ধন চলছে।', 'Player registration is open.')", [venue.id])
  const [sprint] = await admin("insert into tournaments (sport_key, name_bn, name_en, year, format, status, start_date) values ('athletics', 'বার্ষিক ক্রীড়া দিবস ২০২৬', 'Annual Sports Day 2026', 2026, 'event', 'completed', '2026-03-26') returning id")
  await admin("insert into tournament_results (tournament_id, event_name, position, participant_name, performance) values ($1, '১০০ মিটার দৌড়', 1, 'শান্ত মিয়া', '১১.৯ সেকেন্ড'), ($1, '১০০ মিটার দৌড়', 2, 'ফাহিম সরকার', '১২.৩ সেকেন্ড'), ($1, 'দীর্ঘ লাফ', 1, 'আশিক হোসেন', '৫.৮ মিটার')", [sprint.id])

  // ---------- BPL ----------
  const [bpl] = await admin("insert into bpl_seasons (name, name_en, year, settings_json) values ('বৈশাখী প্রিমিয়ার লিগ ২০২৬', 'Boishakhi Premier League 2026', 2026, $1) returning id", [{ registration_open: true, registration_deadline: '2027-01-15', squad_max: 8, team_budget: 50000 }])
  await admin('select bpl_activate_season($1)', [bpl.id]); await admin('update bpl_settings set players_per_side = 6, overs_per_match = 5 where season_id = $1', [bpl.id])
  const roles = ['batsman', 'bowler', 'all_rounder', 'wicket_keeper']; const applied = []
  for (let i = 0; i < 25; i++) applied.push((await asRole(db, 'authenticated', members[i].user, async (tx) => (await tx.query('select bpl_apply($1::jsonb) as id', [JSON.stringify({ playing_role: roles[i % 4], batting_style: i % 5 ? 'right' : 'left', bowling_style: i % 4 === 1 ? 'right_fast' : i % 4 === 2 ? 'left_spin' : 'none', experience: i % 3 ? '' : 'কলেজ দলে তিন বছর খেলেছি।' })])).rows))[0].id)
  await admin('select bpl_review_applications($1, true)', [applied.slice(0, 21)]); await admin('select bpl_review_applications($1, false, $2)', [[applied[21]], 'এই ভূমিকার কোটা পূর্ণ হয়ে গেছে'])
  const squads = []
  for (const [k, [bn, en, short, color]] of [['রাজধলা রয়্যালস', 'Rajdhala Royals', 'RR', '#0B6E2E'], ['কংস কিংস', 'Kangsha Kings', 'KK', '#D90429'], ['পূর্বধলা প্যান্থার্স', 'Purbadhala Panthers', 'PP', '#1D4E89']].entries()) {
    const [team] = await admin('insert into bpl_teams (season_id, name, name_en, short_name, color, purse_budget) values ($1, $2, $3, $4, $5, 50000) returning id', [bpl.id, bn, en, short, color])
    const own = await raw('select id from bpl_players where application_id = any($1) order by name_bn', [applied.slice(k * 6, k * 6 + 6)])
    for (const [n, p] of own.entries()) await admin('update bpl_players set team_id = $1, price = $2, jersey_no = $3 where id = $4', [team.id, 2000 + Math.floor(rnd() * 8) * 500, n * 7 + 3, p.id])
    await admin('update bpl_teams set captain_player_id = $1 where id = $2', [own[0].id, team.id]); await admin('update bpl_teams set team_admin_id = $1 where id = $2', [members[k * 6].id, team.id]); squads.push({ id: team.id, players: own.map((p) => p.id) })
  }
  const [cup] = await admin("insert into bpl_tournaments (season_id, name, name_en, format, overs_per_match) values ($1, 'লিগ পর্ব', 'League stage', 'round_robin', 5) returning id", [bpl.id])
  for (const [n, [x, y]] of [[0, 1], [1, 2], [0, 2]].entries()) {
    const [a, b] = [squads[x], squads[y]]; const [m] = await admin("insert into bpl_matches (tournament_id, match_no, stage, group_name, team_a_id, team_b_id, venue, umpire_id, match_datetime) values ($1, $2, 'group', 'A', $3, $4, 'কলেজ মাঠ, পূর্বধলা', $5, $6) returning id", [cup.id, n + 1, a.id, b.id, members[26].id, `2026-12-${22 + n} 15:00+06`])
    await admin("select bpl_assign_scorer($1, $2, 'primary')", [m.id, users.match_scorer])
    if (n === 2) continue
    await admin("select bpl_start_match($1, $2, 'bat')", [m.id, a.id])
    for (const [bat, bowl] of n ? [[a, b]] : [[a, b], [b, a]]) {
      let next = 2; let s = (await admin('select bpl_start_innings($1, $2, $3, $4, $5) as s', [m.id, bat.id, bat.players[0], bat.players[1], bowl.players[0]]))[0].s
      for (let k = 0; !s.innings.is_closed && !(n && k > 15); k++) {
        if (!s.innings.bowler_id) s = (await admin('select bpl_end_over($1, $2) as s', [m.id, bowl.players[(s.innings.legal_balls / 6) % 5]]))[0].s
        const r = rnd(); const out = r < 0.08 && next < 6
        s = (await admin('select bpl_record_ball($1, $2::jsonb) as s', [m.id, JSON.stringify({ client_uuid: crypto.randomUUID(), ...(out ? { wicket_type: r < 0.04 ? 'bowled' : 'caught', fielder_id: r < 0.04 ? null : bowl.players[5], next_batter_id: bat.players[next++] } : r < 0.15 ? { extra_type: 'wide' } : { runs: pick([0, 1, 1, 1, 2, 4, 6]) }) })]))[0].s
      }
    }
    if (!n) { const [w] = await raw('select winner_team_id from bpl_matches where id = $1', [m.id]); if (w.winner_team_id) await admin("select bpl_declare_result($1, (select result_json || jsonb_build_object('mom_player_id', $2::text) from bpl_matches where id = $1))", [m.id, squads.find((q) => q.id === w.winner_team_id).players[0]]) }
  }
  await raw("update notification_outbox set status = 'sent', sent_at = now()")
}
