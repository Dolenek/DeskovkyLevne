-- Run after quality/install.sql in a disposable compact database.
-- Fixtures are session-local and exercise the installed SQL function.
begin;
set local timezone='Europe/Prague';
do $$
declare source bigint; changed_at timestamptz;
begin
  insert into offer_history.source_offer(seller,product_code,raw_slug,language_key,evidence)
    values('test-shop','test-code','test-game','cs','test') returning offer_id into source;
  insert into offer_history.observation(id,offer_id,currency,checked_at,price,availability,available,preorder)
    values (-1,source,'CZK',now()-interval '31 days',200,'available',true,false),
           (-2,source,'CZK',now()-interval '3 days',100,'available',true,false),
           (-3,source,'EUR',now()-interval '2 days',100,'available',true,false),
           (-4,source,'CZK',now()-interval '1 hour',95,'available',true,false);
  if exists(select from offer_history.drop_evidence(source,'CZK',95,100,now()))
    then raise exception 'One day or mixed currencies'; end if;
  insert into offer_history.observation(id,offer_id,currency,checked_at,price,availability,available,preorder)
    values (-5,source,'CZK',now()-interval '2 days',100,'available',true,false);
  select changed into changed_at from offer_history.drop_evidence(source,'CZK',95,100,now());
  if changed_at is distinct from now()-interval '1 hour' or
    exists(select from offer_history.drop_evidence(source,'CZK',95,100,now()-interval '49 hours')) or
    exists(select from offer_history.drop_evidence(source,'CZK',96,100,now()))
    then raise exception 'Invalid discount boundary'; end if;
  insert into offer_history.rejected_price(receipt,reason) values(-5,'fixture');
  if exists(select from offer_history.drop_evidence(source,'CZK',95,100,now()))
    then raise exception 'Rejected price used'; end if;
end $$;
rollback;
