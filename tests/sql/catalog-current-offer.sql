-- Run after the current-offer migration in an isolated test database.
begin;
insert into public.catalog_slug_seller_state
  (product_name_normalized, seller, availability_label, latest_price,
   previous_price, list_price_with_vat, currency_code, source_url)
values
  ('fixture-game', 'tlamagames', 'Není skladem', 1, 200, 300, 'CZK', 'https://tlama.test'),
  ('fixture-game', 'empty', 'skladem 0 ks', 2, null, null, 'CZK', null),
  ('fixture-game', 'eur', 'In stock', 30, null, null, 'EUR', null),
  ('fixture-game', 'alpha', 'Skladem', 899, 949, 999, 'CZK', 'https://alpha.test'),
  ('fixture-game', 'beta', 'https://schema.org/InStock', 950, 1000, 1200, 'CZK', null),
  ('fixture-game', 'pre', 'Předobjednávka', 499, null, null, 'CZK', null),
  ('fixture-free', 'free', 'Skladem', 0, null, null, 'CZK', null),
  ('fixture-empty', 'missing', 'Skladem', null, 5, null, 'CZK', null),
  ('fixture-pre', 'pre', 'Pre-order', 450, null, null, 'CZK', null);

insert into public.catalog_slug_state
  (product_name_normalized, primary_seller, product_name, latest_price)
values
  ('fixture-game', 'tlamagames', 'TLAMA presentation', 1),
  ('fixture-free', 'free', 'Free', 20),
  ('fixture-empty', 'missing', 'Missing', 15),
  ('fixture-pre', 'pre', 'Preorder', 500);

do $$
begin
  if not exists (
    select from public.catalog_slug_state where product_name_normalized = 'fixture-game'
      and product_name = 'TLAMA presentation' and primary_seller = 'tlamagames'
      and seller_count = 6 and offer_seller = 'alpha' and is_available and latest_price = 899
      and previous_price = 949 and list_price_with_vat = 999 and is_discounted
      and currency_code = 'CZK' and source_url = 'https://alpha.test'
  ) then raise exception 'Wrong stock, seller or mixed presentation and prices'; end if;

  if (select product_name_normalized from public.catalog_slug_state
      where product_name_normalized like 'fixture-%' and latest_price <= 900 and is_available
      order by latest_price, product_name_normalized limit 1 offset 1)
      is distinct from 'fixture-game' then raise exception 'Wrong filtered page'; end if;

  if not exists (select from public.catalog_slug_state where product_name_normalized = 'fixture-empty'
      and latest_price is null and offer_seller is null and not is_available)
    then raise exception 'Invented offer'; end if;
  if not exists (select from public.catalog_slug_state where product_name_normalized = 'fixture-pre'
      and latest_price = 450 and not is_available and availability_status = 'preorder')
    then raise exception 'Wrong preorder'; end if;
end;
$$;

update public.catalog_slug_seller_state set availability_label = 'Not in stock'
where product_name_normalized = 'fixture-game' and seller in ('alpha', 'beta', 'eur');
update public.catalog_slug_state set updated_at = now() where product_name_normalized = 'fixture-game';
do $$
begin
  if not exists (select from public.catalog_slug_state where product_name_normalized = 'fixture-game'
      and latest_price = 1 and not is_available and offer_seller = 'tlamagames')
    then raise exception 'Wrong fallback when all shops are out of stock'; end if;
end;
$$;
rollback;
