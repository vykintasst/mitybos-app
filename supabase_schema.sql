-- Paleiskite šį skriptą Supabase -> SQL Editor -> New Query

create table if not exists public.stores (
  id text primary key,
  name text not null,
  loyalty_card_name text,
  brand_color text
);

create table if not exists public.products (
  id text primary key,
  canonical_name_lt text not null,
  category text not null,
  unit text not null default 'kg',
  kcal_100g numeric not null,
  protein_100g numeric not null,
  carbs_100g numeric not null,
  fat_100g numeric not null
);

create table if not exists public.store_prices (
  product_id text references public.products(id) on delete cascade,
  store_id text references public.stores(id) on delete cascade,
  regular_price numeric(8,2) not null,
  discount_price numeric(8,2),
  loyalty_required boolean default false,
  valid_until date,
  source_url text,
  updated_at timestamptz default now(),
  primary key (product_id, store_id)
);

-- Vartotojų išsaugotos dietos ir ankstesni pasirinkimai (sinchronizacijai tarp įrenginių)
create table if not exists public.user_data (
  user_key text primary key,
  payload jsonb not null,
  updated_at timestamptz default now()
);

alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.store_prices enable row level security;
alter table public.user_data enable row level security;

drop policy if exists "Public read stores" on public.stores;
drop policy if exists "Public read products" on public.products;
drop policy if exists "Public read store_prices" on public.store_prices;
drop policy if exists "Public sync user_data" on public.user_data;

create policy "Public read stores" on public.stores for select using (true);
create policy "Public read products" on public.products for select using (true);
create policy "Public read store_prices" on public.store_prices for select using (true);
create policy "Public sync user_data" on public.user_data for all using (true) with check (true);

insert into public.stores (id, name, loyalty_card_name, brand_color) values
  ('maxima', 'Maxima', 'AČIŪ', '#E30613'),
  ('lidl', 'Lidl', 'Lidl Plus', '#0050AA'),
  ('iki', 'IKI', 'IKI kortelė', '#00853F'),
  ('rimi', 'Rimi', 'Mano Rimi', '#D71920'),
  ('norfa', 'Norfa', 'Norfa', '#0066B3')
on conflict (id) do nothing;

insert into public.products (id, canonical_name_lt, category, unit, kcal_100g, protein_100g, carbs_100g, fat_100g) values
  ('chicken_breast', 'Vištienos krūtinėlė', 'Mėsa', 'kg', 110, 23, 0, 1.5),
  ('chicken_thigh', 'Vištienos šlaunelių mėsa', 'Mėsa', 'kg', 145, 19.5, 0, 7.5),
  ('turkey_breast', 'Kalakutienos krūtinėlė', 'Mėsa', 'kg', 107, 24, 0, 1.2),
  ('beef_mince', 'Jautienos faršas (liesas)', 'Mėsa', 'kg', 155, 21, 0, 8),
  ('beef_steak', 'Jautienos kumpis / nugarinė', 'Mėsa', 'kg', 140, 22, 0, 5.5),
  ('pork_loin', 'Kiaulienos nugarinė', 'Mėsa', 'kg', 143, 22, 0, 6),
  ('pork_mince', 'Kiaulienos faršas (liesesnis)', 'Mėsa', 'kg', 195, 18, 0, 13.5),
  ('ham', 'Virtas kumpis (liesas)', 'Mėsa', 'kg', 115, 18, 1.5, 4),
  ('salmon', 'Lašišos filė', 'Žuvis', 'kg', 208, 20, 0, 13),
  ('tuna', 'Konservuotas tunas savo sultyse', 'Žuvis', 'kg', 116, 25.5, 0, 1),
  ('cod', 'Menkės filė', 'Žuvis', 'kg', 82, 18, 0, 0.7),
  ('tofu', 'Tofu sūris (natūralus)', 'Bakalėja', 'kg', 120, 13, 2, 6.5),
  ('eggs', 'Kiaušiniai (M dydis)', 'Pieno produktai ir kiaušiniai', 'kg', 143, 12.6, 0.7, 9.5),
  ('milk', 'Pienas 2,5%', 'Pieno produktai ir kiaušiniai', 'l', 52, 3.2, 4.7, 2.5),
  ('kefir', 'Kefyras 2,5%', 'Pieno produktai ir kiaušiniai', 'l', 50, 3.0, 4.0, 2.5),
  ('greek_yogurt', 'Graikiškas jogurtas', 'Pieno produktai ir kiaušiniai', 'kg', 97, 9.0, 3.8, 5.0),
  ('sour_cream', 'Grietinė 18%', 'Pieno produktai ir kiaušiniai', 'kg', 186, 2.8, 3.4, 18),
  ('cottage_cheese', 'Varškė 9%', 'Pieno produktai ir kiaušiniai', 'kg', 159, 16.5, 3.0, 9.0),
  ('cheese', 'Fermentinis sūris (Gouda)', 'Pieno produktai ir kiaušiniai', 'kg', 345, 25, 1.5, 27),
  ('mozzarella', 'Mocarelos sūris', 'Pieno produktai ir kiaušiniai', 'kg', 265, 18, 2, 20),
  ('feta', 'Fetos sūris', 'Pieno produktai ir kiaušiniai', 'kg', 264, 14, 4, 21),
  ('butter', 'Sviestas 82%', 'Pieno produktai ir kiaušiniai', 'kg', 740, 0.6, 0.8, 82),
  ('oats', 'Avižiniai dribsniai', 'Bakalėja', 'kg', 379, 13.2, 67.7, 6.5),
  ('semolina', 'Manų kruopos', 'Bakalėja', 'kg', 360, 12.7, 72.8, 1.1),
  ('potatoes', 'Bulvės', 'Daržovės ir vaisiai', 'kg', 77, 2.0, 17.5, 0.1),
  ('sweet_potato', 'Saldžiosios bulvės (batai)', 'Daržovės ir vaisiai', 'kg', 86, 1.6, 20.1, 0.1),
  ('rice', 'Basmati ryžiai', 'Bakalėja', 'kg', 350, 7.5, 78, 0.6),
  ('buckwheat', 'Grikiai', 'Bakalėja', 'kg', 343, 13.3, 71.5, 3.4),
  ('couscous', 'Kuskusas', 'Bakalėja', 'kg', 356, 12.8, 72.4, 0.6),
  ('pasta', 'Pilno grūdo makaronai', 'Bakalėja', 'kg', 352, 13, 69, 2.5),
  ('breadcrumbs', 'Džiūvėsėliai', 'Bakalėja', 'kg', 395, 13, 72, 5.3),
  ('cabbage', 'Baltagūžiai kopūstai', 'Daržovės ir vaisiai', 'kg', 25, 1.3, 5.8, 0.1),
  ('carrots', 'Morkos', 'Daržovės ir vaisiai', 'kg', 41, 0.9, 9.6, 0.2),
  ('onions', 'Svogūnai', 'Daržovės ir vaisiai', 'kg', 40, 1.1, 9.3, 0.1),
  ('zucchini', 'Cukinijos', 'Daržovės ir vaisiai', 'kg', 17, 1.2, 3.1, 0.3),
  ('tomatoes', 'Pomidorai', 'Daržovės ir vaisiai', 'kg', 18, 0.9, 3.9, 0.2),
  ('cucumbers', 'Ilgavaisiai agurkai', 'Daržovės ir vaisiai', 'kg', 15, 0.7, 3.6, 0.1),
  ('bell_pepper', 'Raudonoji paprika', 'Daržovės ir vaisiai', 'kg', 31, 1.0, 6.0, 0.3),
  ('broccoli', 'Brokoliai', 'Daržovės ir vaisiai', 'kg', 34, 2.8, 6.6, 0.4),
  ('spinach', 'Švieži špinatai', 'Daržovės ir vaisiai', 'kg', 23, 2.9, 3.6, 0.4),
  ('mushrooms', 'Pievagrybiai', 'Daržovės ir vaisiai', 'kg', 22, 3.1, 3.3, 0.3),
  ('avocado', 'Avokadai', 'Daržovės ir vaisiai', 'kg', 160, 2.0, 8.5, 14.7),
  ('bananas', 'Bananai', 'Daržovės ir vaisiai', 'kg', 89, 1.1, 22.8, 0.3),
  ('apples', 'Lietuviški obuoliai', 'Daržovės ir vaisiai', 'kg', 52, 0.3, 13.8, 0.2),
  ('berries', 'Šaldytos uogos (mišinys)', 'Daržovės ir vaisiai', 'kg', 55, 1.0, 12.0, 0.4),
  ('olive_oil', 'Alyvuogių aliejus', 'Bakalėja', 'l', 884, 0, 0, 100),
  ('bread', 'Pilno grūdo duona', 'Bakalėja', 'kg', 247, 9.5, 43, 3.5),
  ('tortilla', 'Kvietinės tortilijos', 'Bakalėja', 'kg', 310, 8.5, 52, 7.2),
  ('tomato_sauce', 'Trinti pomidorai (Passata)', 'Bakalėja', 'kg', 32, 1.4, 5.5, 0.2),
  ('beans', 'Raudonosios pupelės (konserv.)', 'Bakalėja', 'kg', 115, 7.5, 18.0, 0.5),
  ('chickpeas', 'Avinžirniai (konserv.)', 'Bakalėja', 'kg', 135, 7.2, 20.0, 2.1),
  ('lentils', 'Raudonieji lęšiai', 'Bakalėja', 'kg', 352, 24.6, 63.4, 1.1),
  ('nuts', 'Migdolų riešutai', 'Bakalėja', 'kg', 579, 21, 21.6, 49.9),
  ('honey', 'Natūralus medus', 'Bakalėja', 'kg', 304, 0.3, 82.4, 0),
  ('dark_choc', 'Juodasis šokoladas 70%', 'Bakalėja', 'kg', 598, 7.8, 45.9, 42.6)
on conflict (id) do nothing;
