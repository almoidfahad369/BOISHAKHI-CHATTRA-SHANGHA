import type { Permission } from './auth'
import type { OptionKey } from './labels'

export type Relation = 'areas' | 'members' | 'committees' | 'positions' | 'terms' | 'sports' | 'venues' | 'teams' | 'users' | 'players'
export type Field = {
  name: string; bn: string; en: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'datetime' | 'select' | 'bool' | 'image' | 'color' | 'url' | 'relation'
  required?: boolean; options?: OptionKey; relation?: Relation; default?: string | number | boolean; min?: number; max?: number
  hint?: [string, string]; half?: boolean; showIf?: [field: string, value: string]
}
export type Column = { name: string; bn: string; en: string; kind?: 'pick' | 'date' | 'datetime' | 'bool' | 'option' | 'image' | 'number' | 'relation' | 'text'; options?: OptionKey; relation?: Relation; strong?: boolean }
export type Resource = {
  table: string; view?: string; permission: Permission[]; title: [string, string]; one: [string, string]; intro?: [string, string]
  order: { column: string; ascending: boolean }[]; search?: string[]; fields: Field[]; columns: Column[]; page?: boolean; scope?: string; noDelete?: boolean; pk?: string
}

const pair = (name: string, bn: string, en: string, type: Field['type'] = 'text'): Field[] => [
  { name: `${name}_bn`, bn, en: `${en} (Bengali)`, type, required: type === 'text' },
  { name: `${name}_en`, bn: `${bn} (ইংরেজি)`, en: `${en} (English)`, type },
]
const title: Column = { name: 'title', bn: 'শিরোনাম', en: 'Title', kind: 'pick', strong: true }
const nameCol: Column = { name: 'name', bn: 'নাম', en: 'Name', kind: 'pick', strong: true }

/** Every simple admin screen is described here once: permission, form, validation and table. */
export const RESOURCES: Record<string, Resource> = {
  areas: {
    table: 'areas', permission: ['areas.manage'], title: ['এলাকা', 'Areas'], one: ['এলাকা', 'area'], page: true, noDelete: true,
    intro: ['সদস্য আবেদন ফর্মে কেবল সক্রিয় এলাকা দেখা যায়। পুরোনো এলাকা মুছে ফেলার বদলে নিষ্ক্রিয় করুন।', 'Only active areas appear on the application form. Deactivate an old area instead of deleting it.'],
    order: [{ column: 'sort_order', ascending: true }], search: ['name_bn', 'name_en'],
    fields: [...pair('name', 'এলাকার নাম', 'Area name').map((f) => ({ ...f, required: true })), { name: 'sort_order', bn: 'ক্রম', en: 'Order', type: 'number', default: 50, required: true, half: true }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', type: 'bool', default: true, half: true }],
    columns: [nameCol, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', kind: 'bool' }, { name: 'sort_order', bn: 'ক্রম', en: 'Order', kind: 'number' }, { name: 'created_at', bn: 'যোগ হয়েছে', en: 'Added', kind: 'date' }],
  },
  notices: {
    table: 'notices', permission: ['notices.manage'], title: ['নোটিশ', 'Notices'], one: ['নোটিশ', 'notice'], page: true,
    order: [{ column: 'published_at', ascending: false }], search: ['title_bn', 'title_en'],
    fields: [...pair('title', 'শিরোনাম', 'Title'), ...pair('body', 'বিস্তারিত', 'Details', 'textarea'),
      { name: 'category', bn: 'ধরন', en: 'Category', type: 'select', options: 'noticeCategory', default: 'general', half: true, required: true }, { name: 'audience', bn: 'কারা দেখবে', en: 'Audience', type: 'select', options: 'audience', default: 'public', half: true, required: true },
      { name: 'published_at', bn: 'প্রকাশের সময়', en: 'Publish at', type: 'datetime', half: true, required: true }, { name: 'expires_at', bn: 'মেয়াদ শেষ', en: 'Expires', type: 'datetime', half: true },
      { name: 'attachment_url', bn: 'সংযুক্তি (ছবি)', en: 'Attachment (image)', type: 'image' }, { name: 'is_pinned', bn: 'সবার উপরে রাখুন', en: 'Pin to top', type: 'bool', default: false }],
    columns: [title, { name: 'category', bn: 'ধরন', en: 'Category', kind: 'option', options: 'noticeCategory' }, { name: 'audience', bn: 'কারা দেখবে', en: 'Audience', kind: 'option', options: 'audience' }, { name: 'is_pinned', bn: 'পিন', en: 'Pinned', kind: 'bool' }, { name: 'published_at', bn: 'প্রকাশ', en: 'Published', kind: 'datetime' }],
  },
  news: {
    table: 'news', permission: ['content.manage'], title: ['সংবাদ', 'News'], one: ['সংবাদ', 'story'], page: true,
    order: [{ column: 'published_at', ascending: false }], search: ['title_bn', 'title_en'],
    fields: [...pair('title', 'শিরোনাম', 'Title'), ...pair('summary', 'সারসংক্ষেপ', 'Summary', 'textarea'), ...pair('body', 'পূর্ণ সংবাদ', 'Story', 'textarea'), { name: 'cover_url', bn: 'প্রচ্ছদ ছবি', en: 'Cover photo', type: 'image' },
      { name: 'published_at', bn: 'প্রকাশের সময়', en: 'Publish at', type: 'datetime', required: true, half: true }, { name: 'is_published', bn: 'প্রকাশিত', en: 'Published', type: 'bool', default: true, half: true }],
    columns: [{ name: 'cover_url', bn: 'ছবি', en: 'Photo', kind: 'image' }, title, { name: 'is_published', bn: 'প্রকাশিত', en: 'Published', kind: 'bool' }, { name: 'published_at', bn: 'সময়', en: 'Date', kind: 'datetime' }],
  },
  gallery: {
    table: 'gallery_items', permission: ['content.manage'], title: ['গ্যালারি', 'Gallery'], one: ['ছবি বা ভিডিও', 'item'], page: true,
    order: [{ column: 'taken_on', ascending: false }], search: ['title_bn', 'title_en'],
    fields: [...pair('title', 'ক্যাপশন', 'Caption'), { name: 'kind', bn: 'ধরন', en: 'Type', type: 'select', options: 'galleryKind', default: 'photo', required: true, half: true }, { name: 'category', bn: 'বিভাগ', en: 'Category', type: 'select', options: 'galleryCategory', default: 'cricket', required: true, half: true },
      { name: 'media_url', bn: 'ছবি', en: 'Photo', type: 'image', required: true, showIf: ['kind', 'photo'] }, { name: 'media_url', bn: 'ইউটিউব ভিডিওর লিংক', en: 'YouTube link', type: 'url', required: true, showIf: ['kind', 'video'] }, { name: 'taken_on', bn: 'তারিখ', en: 'Date', type: 'date', required: true, half: true }],
    columns: [{ name: 'media_url', bn: 'ছবি', en: 'Photo', kind: 'image' }, title, { name: 'category', bn: 'বিভাগ', en: 'Category', kind: 'option', options: 'galleryCategory' }, { name: 'taken_on', bn: 'তারিখ', en: 'Date', kind: 'date' }],
  },
  timeline: {
    table: 'timeline_entries', permission: ['club.manage', 'content.manage'], title: ['ইতিহাসের টাইমলাইন', 'Timeline'], one: ['ঘটনা', 'entry'], page: true, order: [{ column: 'year', ascending: true }],
    fields: [{ name: 'year', bn: 'সাল', en: 'Year', type: 'number', required: true, min: 1950, max: 2200, half: true }, ...pair('title', 'শিরোনাম', 'Title'), ...pair('body', 'বিবরণ', 'Details', 'textarea')],
    columns: [{ name: 'year', bn: 'সাল', en: 'Year', kind: 'text' }, title],
  },
  events: {
    table: 'events', permission: ['events.manage'], title: ['ইভেন্ট ও সভা', 'Events and meetings'], one: ['ইভেন্ট', 'event'], page: true,
    order: [{ column: 'starts_at', ascending: false }], search: ['title_bn', 'title_en'],
    fields: [...pair('title', 'শিরোনাম', 'Title'), { name: 'kind', bn: 'ধরন', en: 'Type', type: 'select', options: 'eventKind', default: 'event', required: true, half: true }, { name: 'audience', bn: 'কারা দেখবে', en: 'Audience', type: 'select', options: 'eventAudience', default: 'public', required: true, half: true },
      { name: 'committee_id', bn: 'কমিটি', en: 'Committee', type: 'relation', relation: 'committees', showIf: ['audience', 'committee'], required: true },
      { name: 'starts_at', bn: 'শুরু', en: 'Starts', type: 'datetime', required: true, half: true }, { name: 'ends_at', bn: 'শেষ', en: 'Ends', type: 'datetime', half: true }, ...pair('location', 'স্থান', 'Place').map((f) => ({ ...f, required: false })), ...pair('body', 'বিস্তারিত', 'Details', 'textarea'), { name: 'minutes', bn: 'সভার কার্যবিবরণী', en: 'Meeting minutes', type: 'textarea', hint: ['সভা শেষে সিদ্ধান্তগুলো লিখুন। কমিটির সদস্যরা পোর্টালে দেখতে পাবেন।', 'Record the decisions after the meeting. Committee members see them in the portal.'] }],
    columns: [title, { name: 'kind', bn: 'ধরন', en: 'Type', kind: 'option', options: 'eventKind' }, { name: 'audience', bn: 'কারা দেখবে', en: 'Audience', kind: 'option', options: 'eventAudience' }, { name: 'starts_at', bn: 'শুরু', en: 'Starts', kind: 'datetime' }],
  },
  terms: {
    table: 'committee_terms', permission: ['committee.manage'], title: ['কমিটির মেয়াদ', 'Committee terms'], one: ['মেয়াদ', 'term'], order: [{ column: 'start_date', ascending: false }],
    fields: [...pair('name', 'মেয়াদের নাম', 'Term name').map((f) => ({ ...f, required: true })), { name: 'start_date', bn: 'শুরু', en: 'Starts', type: 'date', required: true, half: true }, { name: 'end_date', bn: 'শেষ', en: 'Ends', type: 'date', required: true, half: true }, { name: 'is_current', bn: 'বর্তমান মেয়াদ', en: 'Current term', type: 'bool', default: true }],
    columns: [nameCol, { name: 'start_date', bn: 'শুরু', en: 'Starts', kind: 'date' }, { name: 'end_date', bn: 'শেষ', en: 'Ends', kind: 'date' }, { name: 'is_current', bn: 'বর্তমান', en: 'Current', kind: 'bool' }],
  },
  positions: {
    table: 'committee_positions', permission: ['committee.manage'], title: ['কমিটির পদ', 'Positions'], one: ['পদ', 'position'], order: [{ column: 'committee_id', ascending: true }, { column: 'rank', ascending: true }],
    fields: [{ name: 'committee_id', bn: 'কমিটি', en: 'Committee', type: 'relation', relation: 'committees', required: true }, ...pair('title', 'পদের নাম', 'Position').map((f) => ({ ...f, required: true })), ...pair('duties', 'দায়িত্ব', 'Responsibilities', 'textarea'), { name: 'rank', bn: 'ক্রম', en: 'Order', type: 'number', default: 20, required: true, half: true }],
    columns: [title, { name: 'committee_id', bn: 'কমিটি', en: 'Committee', kind: 'relation', relation: 'committees' }, { name: 'rank', bn: 'ক্রম', en: 'Order', kind: 'number' }],
  },
  assignments: {
    table: 'committee_assignments', view: 'committee_directory', permission: ['committee.manage'], title: ['দায়িত্বপ্রাপ্তরা', 'Office holders'], one: ['দায়িত্ব', 'office holder'], scope: 'term_id', order: [{ column: 'sort_order', ascending: true }, { column: 'rank', ascending: true }],
    fields: [{ name: 'position_id', bn: 'পদ', en: 'Position', type: 'relation', relation: 'positions', required: true }, { name: 'member_id', bn: 'সদস্য', en: 'Member', type: 'relation', relation: 'members', hint: ['সদস্য তালিকায় না থাকলে নিচে নাম লিখুন।', 'If the person is not a registered member, type the name below.'] },
      { name: 'name_bn', bn: 'নাম', en: 'Name (Bengali)', type: 'text', half: true }, { name: 'name_en', bn: 'নাম (ইংরেজি)', en: 'Name (English)', type: 'text', half: true }, { name: 'photo_url', bn: 'ওয়েবসাইটের ছবি', en: 'Website photo', type: 'image' }],
    columns: [{ name: 'photo_url', bn: 'ছবি', en: 'Photo', kind: 'image' }, nameCol, title, { name: 'committee', bn: 'কমিটি', en: 'Committee', kind: 'pick' }],
  },
  venues: {
    table: 'venues', permission: ['tournaments.manage', 'sports.manage'], title: ['ভেন্যু', 'Venues'], one: ['ভেন্যু', 'venue'], page: true, order: [{ column: 'name_bn', ascending: true }],
    fields: [...pair('name', 'মাঠের নাম', 'Venue name'), { name: 'address', bn: 'ঠিকানা', en: 'Address', type: 'text' }, { name: 'map_url', bn: 'গুগল ম্যাপ লিংক', en: 'Google Maps link', type: 'url' }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', type: 'bool', default: true }],
    columns: [nameCol, { name: 'address', bn: 'ঠিকানা', en: 'Address' }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', kind: 'bool' }],
  },
  tournaments: {
    table: 'tournaments', view: 'tournament_list', permission: ['tournaments.manage', 'sports.manage'], title: ['টুর্নামেন্ট', 'Tournaments'], one: ['টুর্নামেন্ট', 'tournament'], order: [{ column: 'year', ascending: false }, { column: 'start_date', ascending: false }],
    fields: [...pair('name', 'টুর্নামেন্টের নাম', 'Tournament name'), { name: 'sport_key', bn: 'খেলা', en: 'Sport', type: 'relation', relation: 'sports', required: true, default: 'cricket', half: true }, { name: 'format', bn: 'ধরন', en: 'Format', type: 'select', options: 'tournamentFormat', required: true, default: 't20_auction', half: true },
      { name: 'year', bn: 'সাল', en: 'Year', type: 'number', required: true, min: 1990, max: 2200, half: true }, { name: 'status', bn: 'অবস্থা', en: 'Status', type: 'select', options: 'tournamentStatus', required: true, default: 'draft', half: true },
      { name: 'start_date', bn: 'শুরু', en: 'Starts', type: 'date', half: true }, { name: 'end_date', bn: 'শেষ', en: 'Ends', type: 'date', half: true }, { name: 'registration_deadline', bn: 'নিবন্ধনের শেষ সময়', en: 'Registration closes', type: 'datetime', half: true }, { name: 'venue_id', bn: 'ভেন্যু', en: 'Venue', type: 'relation', relation: 'venues', half: true },
      { name: 'auction_at', bn: 'নিলামের সময়', en: 'Auction date', type: 'datetime', half: true, showIf: ['format', 't20_auction'] }, { name: 'budget_cap', bn: 'প্রতি দলের বাজেট (৳)', en: 'Budget per team (BDT)', type: 'number', default: 50000, half: true, required: true, showIf: ['format', 't20_auction'] }, { name: 'bid_increment', bn: 'বিড বৃদ্ধি (৳)', en: 'Bid increment (BDT)', type: 'number', default: 500, min: 1, half: true, required: true, showIf: ['format', 't20_auction'] }, { name: 'bid_seconds', bn: 'বিডের সময় (সেকেন্ড)', en: 'Bid timer (seconds)', type: 'number', default: 30, min: 5, max: 300, half: true, required: true, showIf: ['format', 't20_auction'] }, { name: 'squad_max', bn: 'স্কোয়াডের সর্বোচ্চ সংখ্যা', en: 'Maximum squad size', type: 'number', default: 15, min: 1, max: 40, half: true, required: true, hint: ['টিম অ্যাডমিন ও অধিনায়ক সহ। দলের আলাদা সীমা থাকলে সেটি খাটবে।', 'Includes the team admin and captain. A limit set on the team itself comes first.'] },
      { name: 'overs_per_innings', bn: 'ইনিংসে ওভার', en: 'Overs per innings', type: 'number', default: 20, min: 1, max: 50, half: true, required: true, showIf: ['sport_key', 'cricket'] }, { name: 'players_per_side', bn: 'প্রতি দলে খেলোয়াড়', en: 'Players per side', type: 'number', default: 11, min: 2, max: 15, half: true, required: true, showIf: ['sport_key', 'cricket'] },
      { name: 'points_win', bn: 'জয়ে পয়েন্ট', en: 'Points for a win', type: 'number', default: 2, half: true, required: true, hint: ['ফুটবলে সাধারণত ৩', 'Football normally uses 3'] }, { name: 'points_tie', bn: 'ড্র বা টাইয়ে পয়েন্ট', en: 'Points for a draw or tie', type: 'number', default: 1, half: true, required: true },
      { name: 'half_minutes', bn: 'প্রতি অর্ধের সময় (মিনিট)', en: 'Minutes per half', type: 'number', default: 45, min: 5, max: 60, half: true, required: true, showIf: ['sport_key', 'football'] },
      { name: 'game_points', bn: 'গেম জিততে পয়েন্ট', en: 'Points to win a game', type: 'number', default: 21, min: 5, max: 50, half: true, required: true, showIf: ['sport_key', 'badminton'] }, { name: 'point_cap', bn: 'সর্বোচ্চ পয়েন্ট', en: 'Highest score', type: 'number', default: 30, min: 5, max: 60, half: true, required: true, showIf: ['sport_key', 'badminton'], hint: ['২০-২০ হলে ২ পয়েন্টে এগোতে হয়, তবে এই সংখ্যায় পৌঁছালেই জয়', 'From 20-all a lead of 2 is needed, but this score always wins'] },
      { name: 'best_of', bn: 'কত গেম বা সেটের খেলা', en: 'Games or sets', type: 'select', options: 'bestOf', default: '3', half: true, required: true, showIf: ['sport_key', 'badminton|volleyball|other'] }, { name: 'score_by_sets', bn: 'সেট ধরে ফল হবে', en: 'Decided by sets won', type: 'bool', default: false, half: true, showIf: ['sport_key', 'volleyball|kabaddi|other'] },
      { name: 'undo_window_minutes', bn: 'কত মিনিটের মধ্যে স্কোর বাতিল করা যাবে', en: 'Minutes in which a score can be undone', type: 'number', default: 0, max: 1440, half: true, required: true, hint: ['০ মানে সীমা নেই। টুর্নামেন্ট অ্যাডমিন সব সময় পারবেন।', '0 means no limit. Tournament staff can always undo.'] },
      { name: 'banner_url', bn: 'ব্যানার ছবি', en: 'Banner', type: 'image' }, ...pair('description', 'বিবরণ', 'Description', 'textarea'), ...pair('rules', 'নিয়মাবলি', 'Rules', 'textarea')],
    columns: [nameCol, { name: 'sport', bn: 'খেলা', en: 'Sport', kind: 'pick' }, { name: 'year', bn: 'সাল', en: 'Year' }, { name: 'status', bn: 'অবস্থা', en: 'Status', kind: 'option', options: 'tournamentStatus' }],
  },
  teams: {
    table: 'teams', view: 'team_summary', permission: ['tournaments.manage', 'sports.manage'], title: ['দল', 'Teams'], one: ['দল', 'team'], scope: 'tournament_id', order: [{ column: 'created_at', ascending: true }],
    fields: [...pair('name', 'দলের নাম', 'Team name'), { name: 'short_name', bn: 'সংক্ষিপ্ত নাম', en: 'Short name', type: 'text', half: true, hint: ['সর্বোচ্চ ৫ অক্ষর, যেমন PT', 'Up to 5 letters, for example PT'] }, { name: 'color', bn: 'দলের রঙ', en: 'Team colour', type: 'color', default: '#0B6E2E', half: true, required: true }, { name: 'logo_url', bn: 'লোগো', en: 'Logo', type: 'image' },
      { name: 'team_admin_id', bn: 'টিম অ্যাডমিন (সদস্য)', en: 'Team Admin (member)', type: 'relation', relation: 'members', hint: ['একজন সদস্য এক টুর্নামেন্টে একটি দলেরই অ্যাডমিন হতে পারেন। তিনি খেললে নিজের দলেই থাকবেন।', 'A member can be Team Admin of one team per tournament. If they play, they play for that team.'] },
      { name: 'captain_player_id', bn: 'অধিনায়ক', en: 'Captain', type: 'relation', relation: 'players', half: true, hint: ['আগে খেলোয়াড়টিকে এই দলে যোগ করুন।', 'Add the player to this team first.'] }, { name: 'max_squad_size', bn: 'সর্বোচ্চ খেলোয়াড়', en: 'Largest squad', type: 'number', min: 1, max: 40, half: true, hint: ['খালি রাখলে টুর্নামেন্টের সীমা', 'Empty uses the tournament limit'] }, { name: 'owner_name', bn: 'মালিকের নাম', en: 'Owner name', type: 'text', half: true },
      { name: 'owner_user_id', bn: 'মালিকের অ্যাকাউন্ট', en: 'Owner account', type: 'relation', relation: 'users', half: true, hint: ['এই অ্যাকাউন্ট থেকে নিলামে সরাসরি বিড করা যাবে।', 'This account can bid directly in the auction.'] }, { name: 'purse', bn: 'পার্স (৳)', en: 'Purse (BDT)', type: 'number', default: 0, required: true, half: true, hint: ['০ রাখলে টুর্নামেন্টের বাজেট বসবে', 'Leave 0 to use the tournament budget'] }, { name: 'group_name', bn: 'গ্রুপ', en: 'Group', type: 'text', half: true }, { name: 'seed', bn: 'সিড', en: 'Seed', type: 'number', half: true }],
    columns: [{ name: 'logo_url', bn: 'লোগো', en: 'Logo', kind: 'image' }, nameCol, { name: 'team_admin_id', bn: 'টিম অ্যাডমিন', en: 'Team Admin', kind: 'relation', relation: 'members' }, { name: 'captain_player_id', bn: 'অধিনায়ক', en: 'Captain', kind: 'relation', relation: 'players' }, { name: 'squad_count', bn: 'স্কোয়াড', en: 'Squad', kind: 'number' }, { name: 'remaining', bn: 'অবশিষ্ট পার্স', en: 'Purse left', kind: 'number' }],
  },
  players: {
    table: 'tournament_players', permission: ['tournaments.manage', 'sports.manage'], title: ['খেলোয়াড়', 'Players'], one: ['খেলোয়াড়', 'player'], scope: 'tournament_id', order: [{ column: 'category', ascending: true }, { column: 'created_at', ascending: true }], search: ['name_bn', 'name_en'],
    fields: [{ name: 'member_id', bn: 'সদস্য', en: 'Member', type: 'relation', relation: 'members', hint: ['বাইরের খেলোয়াড় হলে খালি রেখে নাম লিখুন।', 'For an outside player, leave this empty and type the name.'] }, { name: 'name_bn', bn: 'নাম', en: 'Name (Bengali)', type: 'text', half: true }, { name: 'name_en', bn: 'নাম (ইংরেজি)', en: 'Name (English)', type: 'text', half: true }, { name: 'photo_url', bn: 'ছবি', en: 'Photo', type: 'image' },
      { name: 'category', bn: 'ক্যাটাগরি', en: 'Category', type: 'select', options: 'playerCategory', required: true, default: 'C', half: true }, { name: 'role', bn: 'ভূমিকা', en: 'Role', type: 'select', options: 'playerRole', required: true, default: 'all_rounder', half: true }, { name: 'base_price', bn: 'ভিত্তিমূল্য (৳)', en: 'Base price (BDT)', type: 'number', default: 1000, required: true, half: true }, { name: 'status', bn: 'অবস্থা', en: 'Status', type: 'select', options: 'playerStatus', required: true, default: 'available', half: true },
      { name: 'team_id', bn: 'দল', en: 'Team', type: 'relation', relation: 'teams', half: true, hint: ['নিলাম ছাড়া সরাসরি দলে নিতে বাছাই করুন।', 'Choose a team to add the player without an auction.'] }, { name: 'jersey_no', bn: 'জার্সি নম্বর', en: 'Jersey number', type: 'number', half: true, max: 999 }, { name: 'batting_style', bn: 'ব্যাটিং ধরন', en: 'Batting style', type: 'text', half: true }, { name: 'bowling_style', bn: 'বোলিং ধরন', en: 'Bowling style', type: 'text', half: true }, { name: 'career_note', bn: 'আগের পরিসংখ্যান', en: 'Past record', type: 'textarea' }],
    columns: [nameCol, { name: 'category', bn: 'ক্যাটাগরি', en: 'Category', kind: 'option', options: 'playerCategory' }, { name: 'role', bn: 'ভূমিকা', en: 'Role', kind: 'option', options: 'playerRole' }, { name: 'team_id', bn: 'দল', en: 'Team', kind: 'relation', relation: 'teams' }, { name: 'base_price', bn: 'ভিত্তিমূল্য', en: 'Base price', kind: 'number' }, { name: 'status', bn: 'অবস্থা', en: 'Status', kind: 'option', options: 'playerStatus' }],
  },
  results: {
    table: 'tournament_results', permission: ['tournaments.manage', 'sports.manage'], title: ['ফলাফল', 'Results'], one: ['ফলাফল', 'result'], scope: 'tournament_id', order: [{ column: 'event_name', ascending: true }, { column: 'position', ascending: true }],
    fields: [{ name: 'event_name', bn: 'ইভেন্ট', en: 'Event', type: 'text', required: true, hint: ['যেমন ১০০ মিটার দৌড়', 'For example 100 metre sprint'] }, { name: 'position', bn: 'স্থান', en: 'Position', type: 'number', required: true, min: 1, max: 100, half: true }, { name: 'participant_name', bn: 'প্রতিযোগী', en: 'Participant', type: 'text', required: true, half: true }, { name: 'performance', bn: 'সময় / দূরত্ব / স্কোর', en: 'Time / distance / score', type: 'text' }],
    columns: [{ name: 'event_name', bn: 'ইভেন্ট', en: 'Event', strong: true }, { name: 'position', bn: 'স্থান', en: 'Position', kind: 'number' }, { name: 'participant_name', bn: 'প্রতিযোগী', en: 'Participant' }, { name: 'performance', bn: 'ফল', en: 'Performance' }],
  },
  sports: {
    table: 'sports', pk: 'key', permission: ['sports.manage'], title: ['খেলার ধরন', 'Sports'], one: ['খেলা', 'sport'], page: true, noDelete: true, order: [{ column: 'sort_order', ascending: true }],
    fields: [{ name: 'key', bn: 'কোড (ইংরেজি)', en: 'Code', type: 'text', required: true, half: true, hint: ['যেমন table_tennis। পরে বদলাবেন না।', 'For example table_tennis. Do not change it later.'] }, { name: 'engine', bn: 'স্কোরিং পদ্ধতি', en: 'Scoring method', type: 'select', options: 'engine', required: true, default: 'generic', half: true }, ...pair('name', 'খেলার নাম', 'Sport name').map((f) => ({ ...f, required: true })), { name: 'sort_order', bn: 'ক্রম', en: 'Order', type: 'number', default: 50, required: true, half: true }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', type: 'bool', default: true, half: true }],
    columns: [nameCol, { name: 'engine', bn: 'স্কোরিং', en: 'Scoring', kind: 'option', options: 'engine' }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', kind: 'bool' }],
  },
  sponsors: {
    table: 'sponsors', permission: ['finance.manage'], title: ['স্পনসর', 'Sponsors'], one: ['স্পনসর', 'sponsor'], page: true, order: [{ column: 'sort_order', ascending: true }, { column: 'name', ascending: true }],
    intro: ['ওয়েবসাইটে শুধু নাম, লোগো ও লিংক দেখা যায়। যোগাযোগের ব্যক্তি ও ফোন কখনো প্রকাশ হয় না।', 'The website shows only the name, logo and link. The contact person and phone are never published.'],
    fields: [{ name: 'name', bn: 'প্রতিষ্ঠানের নাম', en: 'Organisation', type: 'text', required: true }, { name: 'logo_url', bn: 'লোগো', en: 'Logo', type: 'image' }, { name: 'contact_name', bn: 'যোগাযোগের ব্যক্তি', en: 'Contact person', type: 'text', half: true }, { name: 'phone', bn: 'ফোন', en: 'Phone', type: 'text', half: true }, { name: 'website', bn: 'ওয়েবসাইট', en: 'Website', type: 'url' }, { name: 'on_bpl', bn: 'BPL পাতা ও পর্দায় দেখান', en: 'Show on BPL pages and screens', type: 'bool', default: false, half: true }, { name: 'on_tournaments', bn: 'টুর্নামেন্ট পাতা ও পর্দায় দেখান', en: 'Show on tournament pages and screens', type: 'bool', default: false, half: true }, { name: 'sort_order', bn: 'ক্রম', en: 'Order', type: 'number', default: 100, required: true, half: true }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', type: 'bool', default: true, half: true }],
    columns: [{ name: 'logo_url', bn: 'লোগো', en: 'Logo', kind: 'image' }, { name: 'name', bn: 'নাম', en: 'Name', strong: true }, { name: 'on_bpl', bn: 'BPL', en: 'BPL', kind: 'bool' }, { name: 'on_tournaments', bn: 'টুর্নামেন্ট', en: 'Tournaments', kind: 'bool' }, { name: 'contact_name', bn: 'যোগাযোগ', en: 'Contact' }, { name: 'phone', bn: 'ফোন', en: 'Phone' }],
  },
  'fee-plans': {
    table: 'fee_plans', permission: ['finance.manage'], title: ['চাঁদার ধরন', 'Fee plans'], one: ['চাঁদার ধরন', 'fee plan'], page: true, order: [{ column: 'created_at', ascending: true }],
    fields: [...pair('name', 'নাম', 'Name'), { name: 'amount', bn: 'পরিমাণ (৳)', en: 'Amount (BDT)', type: 'number', required: true, min: 1, half: true }, { name: 'frequency', bn: 'কত দিন পরপর', en: 'Frequency', type: 'select', options: 'frequency', required: true, default: 'monthly', half: true }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', type: 'bool', default: true }],
    columns: [nameCol, { name: 'amount', bn: 'পরিমাণ', en: 'Amount', kind: 'number' }, { name: 'frequency', bn: 'কত দিন পরপর', en: 'Frequency', kind: 'option', options: 'frequency' }, { name: 'is_active', bn: 'সক্রিয়', en: 'Active', kind: 'bool' }],
  },
}

/** Fields hidden by a `showIf` rule are neither rendered, validated nor saved. */
export const activeFields = (fields: Field[], values: Record<string, unknown>) => fields.filter((f) => !f.showIf || f.showIf[1].split('|').includes(String(values[f.showIf[0]] ?? '')))
