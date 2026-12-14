# いくつかの event で使う部品
from dsl import *

JOB = {"asset": "job"}
IND = {"random_choice": ["sogo", "export", "domestic", "it"]}
REC = {"asset": "recommend"}
# 役職ごとの、昇進できる年齢。入社 3 年はだれも上がらない
RANK_AGE = [(1, 26), (2, 32), (3, 39), (4, 47)]
def promo_self(): return allc(selfp(held_years=rng(3)), anyc(*[allc(age(a), selfp(rank=k)) for k, a in RANK_AGE]), hasnt("bad_mark"))
def promo_ok(): return allc(anyc(*[allc(age(a), has("job", rank=k, held_years=rng(3))) for k, a in RANK_AGE]), hasnt("bad_mark"))
def promote(target=JOB): return [prop("rank", add=1, target=target), salp(2.5, target=target, src="promotion")]
def job_change(sal_pct):
    return [salp(sal_pct, target=JOB, src="job_change"), prop("industry", set=IND, target=JOB), cnt("job_change"),
            iff(notc(skill("job_hopper")), [prop("rank", add=-1, target=JOB)])]
def new_job(salary, rank=1): return gain("job", industry=IND, salary=mul(salary, PRICE), rank=rank)
