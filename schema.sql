-- NEXUS AI — Supabase schema (Phase 2/3). Run in Supabase SQL editor.
-- RLS on everywhere; anon gets nothing. Worker uses service-role key server-side only.
create extension if not exists pgcrypto;
create table if not exists customers(id bigint generated always as identity primary key,
  name text not null,email text unique,phone text,created_at timestamptz default now());
create table if not exists products(id bigint generated always as identity primary key,
  name text not null unique,description text,price numeric(12,2) not null check(price>=0),
  stock int not null default 0 check(stock>=0),category text,image_url text,
  created_at timestamptz default now(),updated_at timestamptz default now());
create table if not exists orders(id bigint generated always as identity primary key,
  customer_id bigint references customers(id),amount numeric(12,2) not null,
  status text not null default 'pending' check(status in('pending','processing','shipped','delivered','cancelled')),
  created_at timestamptz default now(),updated_at timestamptz default now());
create table if not exists order_items(id bigint generated always as identity primary key,
  order_id bigint not null references orders(id) on delete cascade,
  product_id bigint references products(id),qty int not null check(qty>0),price numeric(12,2) not null);
create table if not exists payments(id text primary key, -- Razorpay payment id
  order_id bigint references orders(id),amount numeric(12,2) not null,
  status text not null check(status in('created','captured','failed','refunded')),
  method text,raw jsonb,created_at timestamptz default now());
create table if not exists agent_tasks(id uuid primary key default gen_random_uuid(),
  instruction text not null,plan jsonb,status text default 'planned',result jsonb,
  created_at timestamptz default now());
create table if not exists approvals(id bigint generated always as identity primary key,
  title text not null,detail text,action jsonb not null,
  status text not null default 'pending' check(status in('pending','approved','rejected')),
  created_at timestamptz default now(),decided_at timestamptz);
create table if not exists audit_logs(id bigint generated always as identity primary key,
  actor text not null,action text not null,detail text,created_at timestamptz default now());
create table if not exists health_checks(id bigint generated always as identity primary key,
  target text not null,ok boolean not null,ms int,checked_at timestamptz default now());
create index if not exists idx_orders_status on orders(status);
create index if not exists idx_payments_status on payments(status);
create index if not exists idx_audit_created on audit_logs(created_at desc);
alter table customers enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
alter table agent_tasks enable row level security;
alter table approvals enable row level security;
alter table audit_logs enable row level security;
alter table health_checks enable row level security;
-- Public storefront may read products only; everything else is service-role (Worker) only.
drop policy if exists "public read products" on products;
create policy "public read products" on products for select using (true);
