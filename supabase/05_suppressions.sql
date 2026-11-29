-- Projet : évaluations en ligne · suppressions réservées à l’enseignant(e) connecté(e)
-- Auteur : Tom Rougeaud · Licence : CC BY-NC 4.0
-- Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
-- À coller UNE FOIS dans Supabase > SQL Editor > Run (projet flash-maths).
-- Ce script ne supprime rien maintenant : il crée 5 fonctions utilisables seulement avec un jeton enseignant(e).

create or replace function public.eval_admin_classe_supprimer(p_token text, p_classe uuid) returns jsonb language plpgsql security definer set search_path = evaluation, extensions as $$
declare a uuid := evaluation.ev_admin(p_token);
begin delete from evaluation.classes where id = p_classe; return jsonb_build_object('ok', true); end $$;

create or replace function public.eval_admin_eleve_supprimer(p_token text, p_eleve uuid) returns jsonb language plpgsql security definer set search_path = evaluation, extensions as $$
declare a uuid := evaluation.ev_admin(p_token);
begin delete from evaluation.eleves where id = p_eleve; return jsonb_build_object('ok', found); end $$;

create or replace function public.eval_admin_affectation_retirer(p_token text, p_eval text, p_classe uuid) returns jsonb language plpgsql security definer set search_path = evaluation, extensions as $$
declare a uuid := evaluation.ev_admin(p_token);
begin delete from evaluation.affectations where evaluation_id = p_eval and classe_id = p_classe; return jsonb_build_object('ok', true); end $$;

create or replace function public.eval_admin_copie_reinit(p_token text, p_eleve uuid, p_eval text) returns jsonb language plpgsql security definer set search_path = evaluation, extensions as $$
declare a uuid := evaluation.ev_admin(p_token);
begin delete from evaluation.copies where eleve_id = p_eleve and evaluation_id = p_eval; return jsonb_build_object('ok', found); end $$;

-- Purge de fin d’année : copies, et si demandé élèves et classes
create or replace function public.eval_admin_purger(p_token text, p_tout boolean) returns jsonb language plpgsql security definer set search_path = evaluation, extensions as $$
declare a uuid := evaluation.ev_admin(p_token);
begin
  delete from evaluation.copies where id is not null;
  if p_tout then delete from evaluation.eleves where id is not null; delete from evaluation.classes where id is not null; end if;
  return jsonb_build_object('ok', true);
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('eval_admin_classe_supprimer','eval_admin_eleve_supprimer','eval_admin_affectation_retirer','eval_admin_copie_reinit','eval_admin_purger') loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end $$;
