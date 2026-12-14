// 資産運用人生ゲーム balance simulation（ルール v5：税・スプレッドなし、% ファクター、インフレ＝生活費の上がり、子供・企業型 DC・ロック）
//   cash の flow は Market の時点で全部見える。見えないのは card の値段（MTM）だけ
//   期ごとに時代が変わる。relic は build を強化する
//   毎年：節目 → Market（3 候補）→ 決算（cash が負なら破産）
// build: gcc -O3 -march=native -o sim4 sim4.c -lm
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

static int P_runs = 20000; static unsigned long long P_seed = 1;
static double P_scale = 0.05, P_spread = 0.0;
static double P_L0 = 240, P_pi0 = 0.0, P_piF = 0.05, P_sg = 0.03, P_jsScale = 0.8, P_cash0 = 400;
static double P_marry = 0.7, P_dual = 0.5, P_spouse = 200, P_marryL = 70, P_marryNonDual = 40, P_wedding = 300;
static double P_kidL = 60, P_edu = 400, P_kidNeed = 300;
static double P_house = 0.5, P_houseV = 3000, P_down = 600, P_mortPay = 120, P_mortRate = 0.015, P_rentSave = 150;
static double P_kidY = 10, P_dc = 0.05, P_lockP = 0.05; static int P_lockN = 2, P_dcAge = 60;
static double P_care = 0.5, P_careL = 60, P_medP = 0.1, P_medL = 100, P_carP = 0.1, P_carL = 150;
static double P_pension = 100, P_pensionSp = 80;
static double P_crash0 = 0.05, P_crashBoom = 0.03;
static double P_coupon = 0.02, P_secRate = 0.03, P_cardRate = 0.15, P_cardLim = 100;
static double P_scholar = 30; static int P_scholarEnd = 35;
static double P_eraP = 0.6;            // 時代の偏りが出る確率 / 年
static double P_rndBuy = 0.6, P_rndSell = 0.15, P_rndLoan = 0.15;
static int    P_offer = 3;
static double P_lev = 0.5;
static int    P_relicAge1 = 30, P_relicAge2 = 45;
static double R_comp = 0.015, R_plan = 1.0, R_hunt = 0.4, R_indepFrac = 0.5, R_indepCut = 0.15;

static unsigned long long rs;
static inline unsigned long long rnd(void) { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return rs; }
static inline double u01(void) { return (rnd() >> 11) * (1.0 / 9007199254740992.0); }
static inline int d6(void) { return (int)(u01() * 6) + 1; }
static inline double gauss(void) { double u = u01() + 1e-12, v = u01(); return sqrt(-2 * log(u)) * cos(2 * M_PI * v); }

#define NF 4
#define NY 61
static double REG[13][NF]; static double P_inf23 = -1;
static const double CRASH[4][NF] = { {-3,-1,0,-1}, {-3,-1,-2,0}, {-2,1,0,3}, {-1,2,3,2} };
static void set_regimes(void) {
    for (int s = 2; s <= 12; s++) { double *v = REG[s];
        if (s <= 3) { v[0]=-2; v[1]=-1; v[2]=-1; v[3]=P_inf23; } else if (s <= 5) { v[0]=0; v[1]=-1; v[2]=-1; v[3]=0; }
        else if (s <= 8) { v[0]=1; v[1]=0; v[2]=0; v[3]=0; } else if (s <= 10) { v[0]=2; v[1]=1; v[2]=1; v[3]=1; }
        else { v[0]=3; v[1]=1; v[2]=1; v[3]=2; } }
}
// 時代
#define NE 6
static const char *EN[NE] = {"高度成長","デフレ","インフレ","バブル","金融緩和","円安"};
static const double EOFF[NE][NF] = { {1,0,0,0}, {-1,-1,0,-1}, {0,1,0,1}, {1,0,0,1}, {0,-1,0,0}, {0,0,1,0} };
static const double EDEP[NE] = {0.03, 0.0, 0.01, 0.01, 0.0, 0.005};   // 預金の利子
static const double ELOAN[NE] = {1.3, 1.0, 1.3, 1.0, 0.5, 1.0};     // 借金の金利の倍率

enum { IDX, GRO, HDV, REIT, GOLD, INFB, BOND, NC };
static double CX[NC][NF]  = { {1,0,0,0}, {2,-1,0,0}, {1,-1,0,0}, {1,-2,0,1}, {0,0,0,2}, {0,0,0,1}, {0,-1,0,-1} };
static double CMU[NC]     = {0.005, 0.01, -0.02, -0.015, 0.01, 0.02, 0};
static double CVOL[NC]    = {0.10, 0.18, 0.10, 0.12, 0.12, 0.02, 0.01};
static double CYLD[NC]    = {0.015, 0, 0.04, 0.045, 0, 0.005, 0};
static double CCRASH[NC]  = {0, -0.20, 0, 0, 0.30, 0, 0};
static double CCOLL[NC]   = {0.5, 0.5, 0.5, 0.5, 0.5, 0.8, 0.8};
static const double JS[4] = {400, 350, 380, 330};
static const double JX[4][NF] = { {1,0,0,0}, {0,0,0,0}, {1,0,1,0}, {2,0,0,0} };
static const double JDEF[4] = {0.002, 0, 0.005, 0.03};

#define NB 10
static const char *BN[NB] = {"適当","預金だけ","インデックス","成長株","配当ロード","(なし)","逆張り","レバレッジ","物価連動","守りへ切替"};
// relic bit：1 複利の魔法 2 業界通 4 配当貴族 8 経済的自立 16 暴落ハンター 32 計画家 64 インフレ・ファイター 128 借金上手
static const int BREL[NB][2] = { {0,0}, {0,0}, {1,1}, {2,2}, {4,8}, {0,0}, {16,16}, {128,2}, {64,64}, {8,8} };

typedef struct {
    double f[NY][NF]; int crash[NY]; int era[NY]; double z[NY][NC]; double rr[NY][8]; int offer[NY][NC];
    double medU[NY], carU[NY], defU[NY], lockU[NY]; int lockC[NY]; double zdc[NY]; int gak[2];
    int job, married, dual, kids, house, care; int eras[4];
} World;

static void make_world(World *W) {
    for (int p = 0; p < 4; p++) W->eras[p] = rnd() % NE;
    int boom = 0;
    for (int t = 0; t < NY; t++) {
        int p = t / 15; if (p > 3) p = 3; int e = W->eras[p]; W->era[t] = e;
        int s = d6() + d6();
        for (int i = 0; i < NF; i++) W->f[t][i] = REG[s][i];
        if (u01() < P_eraP) for (int i = 0; i < NF; i++) W->f[t][i] += EOFF[e][i];
        double pc = P_crash0 + P_crashBoom * boom;
        if (e == 3 && t % 15 >= 10) pc += 0.10;          // バブルの終わり
        W->crash[t] = 0;
        if (u01() < pc) { int c = rnd() % 4; W->crash[t] = 1; for (int i = 0; i < NF; i++) W->f[t][i] += CRASH[c][i]; boom = 0; }
        else if (W->f[t][0] >= 2) boom++; else boom = 0;
        for (int i = 0; i < NF; i++) { if (W->f[t][i] > 3) W->f[t][i] = 3; if (W->f[t][i] < -3) W->f[t][i] = -3; }
        for (int c = 0; c < NC; c++) W->z[t][c] = gauss();
        int idx[NC]; for (int c = 0; c < NC; c++) idx[c] = c;
        for (int c = NC - 1; c > 0; c--) { int j = rnd() % (c + 1); int tmp = idx[c]; idx[c] = idx[j]; idx[j] = tmp; }
        for (int c = 0; c < NC; c++) W->offer[t][c] = (P_offer == 0);
        for (int k = 0; k < P_offer && k < NC; k++) W->offer[t][idx[k]] = 1;
        for (int k = 0; k < 8; k++) W->rr[t][k] = u01();
        W->medU[t] = u01(); W->carU[t] = u01(); W->defU[t] = u01(); W->lockU[t] = u01(); W->lockC[t] = rnd() % NC; W->zdc[t] = gauss();
    }
    W->job = rnd() % 4; W->married = u01() < P_marry; W->dual = W->married && u01() < P_dual;
    W->kids = rnd() % 3; W->gak[0] = d6() % 5 + 1; W->gak[1] = d6() % 5 + 1; W->house = u01() < P_house; W->care = u01() < P_care;
}

static double dot(const double *a, const double *b) { double s = 0; for (int i = 0; i < NF; i++) s += a[i] * b[i]; return s; }
typedef struct { double face, m; int mat, planned; } Bond;
typedef struct { double cash, V[NC], held[NC], bonus[NC]; Bond bonds[64]; int nb; double sec, card, mort; int mortLeft; double houseV; int hasHouse; double dc; int lockTo[NC]; int age; } St;
static double bondVal(const St *s) { double v = 0; for (int k = 0; k < s->nb; k++) v += s->bonds[k].face * s->bonds[k].m; return v; }
static double collLimit(const St *s) { double v = 0; for (int c = 0; c < NC; c++) if (s->lockTo[c] <= s->age) v += s->V[c] * CCOLL[c]; return v + bondVal(s) * CCOLL[BOND]; }
static double g_spread;
static void buy(St *s, int c, double amt) { if (amt <= 0) return; s->V[c] += amt * (1 - g_spread / 2); s->cash -= amt; }
static double sell(St *s, int c, double want) {
    if (s->lockTo[c] > s->age) return 0;
    double v = s->V[c] * (1 - g_spread / 2); if (v <= 0 || want <= 0) return 0;
    if (v <= want) { s->cash += v; s->V[c] = 0; s->held[c] = 0; return v; }
    s->V[c] -= want / (1 - g_spread / 2); s->cash += want; return want; }
static double sellBonds(St *s, double want) { double got = 0;
    while (s->nb > 0 && got < want) { int k = 0; for (int j = 1; j < s->nb; j++) if (s->bonds[j].mat > s->bonds[k].mat) k = j;
        double v = s->bonds[k].face * s->bonds[k].m * (1 - g_spread / 2); s->cash += v; got += v; s->bonds[k] = s->bonds[--s->nb]; }
    return got; }

typedef struct { int dead_age; double final_w; int dead_by_mtm; int kids, house; double kidNet; } Result;

static Result run(const World *W, int b, int relicOn) {
    St S; memset(&S, 0, sizeof S); S.cash = P_cash0;
    double L = P_L0, price = 1, sal = JS[W->job] * P_jsScale, salSp = P_spouse; double jx[NF]; memcpy(jx, JX[W->job], sizeof jx);
    int kids = 0; Result R = {0}; int hasDC = (W->job == 0 || W->job == 2);
    double salNow = sal; // 今年の salary（前の決算で決まる）
    for (int t = 0; t < NY; t++) {
        int age = 20 + t; const double *f = W->f[t]; int e = W->era[t]; S.age = age;
        if (W->lockU[t] < P_lockP && S.V[W->lockC[t]] > 0) S.lockTo[W->lockC[t]] = age + P_lockN;   // 流動性が死ぬ event
        if (age == P_dcAge && S.dc > 0) { S.V[IDX] += S.dc; S.dc = 0; }                             // 企業型 DC のロックが外れる
        int rel = 0; if (relicOn) { if (age >= P_relicAge1) rel |= BREL[b][0]; if (age >= P_relicAge2) rel |= BREL[b][1]; }
        g_spread = P_spread; if ((rel & 16) && t > 0 && W->crash[t - 1]) g_spread = 0;
        // ===== 節目 =====
        double liquid = S.cash + bondVal(&S); for (int c = 0; c < NC; c++) liquid += S.V[c];
        double once = 0;
        if (age == 27 && W->married) { L += (W->dual ? P_marryL : P_marryNonDual) * price; once += P_wedding * price; }
        if (age == 34) { kids = W->kids; if (b != 0) while (kids > 0 && liquid < P_kidNeed * price * kids) kids--; R.kids = kids; }
        if (age == 42 && W->house && (b == 0 || liquid > P_down * price * 1.5)) {
            S.hasHouse = 1; S.houseV = P_houseV * price; S.mort = (P_houseV - P_down) * price; S.mortLeft = 25; once += P_down * price; L -= P_rentSave * price; R.house = 1; }
        // ===== 今年の cash の flow（全部見える） =====
        double spend = L;
        double kidIn = 0;
        for (int k = 0; k < kids; k++) { int ka = age - (34 + 2 * k); if (ka >= 0 && ka < 22) { spend += P_kidL * price; R.kidNet -= P_kidL * price; } if (ka == 18) { spend += P_edu * price; R.kidNet -= P_edu * price; }
            if (ka >= 22) { kidIn += P_kidY * W->gak[k] * price; R.kidNet += P_kidY * W->gak[k] * price; } }
        if (W->care && age >= 57 && age < 62) spend += P_careL * price;
        if (age < P_scholarEnd) spend += P_scholar;
        if (age >= 60 && W->medU[t] < P_medP) once += P_medL * price;
        if (W->carU[t] < P_carP && age < 75) once += P_carL * price;
        double mortPay = (S.hasHouse && S.mortLeft > 0) ? P_mortPay * price : 0;
        double rateMul = ELOAN[e] * ((rel & 128) ? 0.5 : 1);
        double inc = 0;
        if (age < 65) inc += salNow + (W->dual ? salSp : 0); else inc += P_pension * price + (W->married ? P_pensionSp * price : 0);
        inc += kidIn;
        // ===== Market =====
        double lim = collLimit(&S);
        if (S.sec > lim) { double ex = S.sec - lim, got = 0; for (int c = 0; c < NC && got < ex; c++) got += sell(&S, c, ex - got);
            if (got < ex) got += sellBonds(&S, ex - got); double pay = fmin(got, ex); S.cash -= pay; S.sec -= pay; }
        // 配当・利子は Market の後の持ち物で決まる。考える player はそれも数えて必要な cash を出す
        const int *off = W->offer[t];
        #define FLOW_IN() ({ double y = 0; for (int c = 0; c < NC; c++) { double yl = CYLD[c]; if ((rel & 4) && yl >= 0.03) yl += fmin(0.02, 0.003 * S.held[c]); y += S.V[c] * yl; } \
                             for (int k = 0; k < S.nb; k++) { y += S.bonds[k].face * P_coupon; if (S.bonds[k].mat == age) y += S.bonds[k].face * (((rel & 32) && S.bonds[k].planned) ? R_plan : 1); } y; })
        double interest = S.sec * P_secRate * rateMul + S.card * P_cardRate;
        double free = 0;
        if ((rel & 8)) { double y = FLOW_IN(); double pen = age >= 65 ? inc : 0; if (y + pen >= R_indepFrac * spend) free = R_indepCut * spend; }
        double out = spend - free + once + mortPay + interest;
        if (b == 0) {
            const double *u = W->rr[t];
            if (u[0] < P_rndBuy) { int c = (int)(u[1] * NC); int tr = 0; while (!off[c] && tr++ < NC) c = (c + 1) % NC; buy(&S, c, fmax(0, S.cash) * (0.3 + 0.7 * u[2])); }
            if (u[3] < P_rndSell) { int c = (int)(u[4] * NC); sell(&S, c, S.V[c] * u[5]); }
            if (u[6] < P_rndLoan) { if (u[7] < 0.5) { double l = P_cardLim * price - S.card; if (l > 0) { S.card += l; S.cash += l; } }
                else { double l = collLimit(&S) - S.sec; if (l > 0) { S.sec += l * u[2]; S.cash += l * u[2]; } } }
        } else {
            double need = out - inc - FLOW_IN();
            for (int it = 0; it < 4 && S.cash < need + 0.01 * spend; it++) { // 足りない分を売る（売ると配当が減るのでくり返す）
                double want = need + 0.01 * spend - S.cash;
                static const int ORD[NC] = {INFB, BOND, HDV, IDX, REIT, GOLD, GRO};
                if (b == 9) want -= sellBonds(&S, want);
                for (int o = 0; o < NC && want > 0; o++) { int c = ORD[o]; if (c == BOND) continue; want -= sell(&S, c, want); }
                if (want > 0) want -= sellBonds(&S, want);
                if (want > 0) { double l = collLimit(&S) - S.sec; if (l > 0) { double x = fmin(l, want); S.sec += x; S.cash += x; want -= x; } }
                if (want > 0) { double l = P_cardLim * price - S.card; if (l > 0) { double x = fmin(l, want); S.card += x; S.cash += x; want -= x; } }
                need = out - inc - FLOW_IN();
                if (want > 0) R.dead_by_mtm = 1;
            }
            double sur = S.cash - fmax(need, 0) - 0.02 * spend;
            if (b == 6) sur -= (t > 0 && W->crash[t - 1]) ? 0 : 1.5 * spend;
            if (sur > 0 && b != 1) {
                int pref[3] = {-1, -1, -1}; double bondFrac = 0;
                switch (b) {
                    case 2: pref[0] = IDX; pref[1] = HDV; pref[2] = REIT; break;
                    case 3: pref[0] = GRO; pref[1] = IDX; break;
                    case 4: pref[0] = HDV; pref[1] = REIT; pref[2] = IDX; break;
                    case 5: pref[0] = IDX; pref[1] = HDV; bondFrac = 0.3; break;
                    case 6: pref[0] = IDX; pref[1] = GRO; pref[2] = HDV; break;
                    case 7: pref[0] = GRO; pref[1] = IDX; pref[2] = HDV; break;
                    case 8: pref[0] = GOLD; pref[1] = INFB; pref[2] = IDX; break;
                    case 9: if (age < 55) { pref[0] = IDX; pref[1] = HDV; } else { pref[0] = HDV; bondFrac = 0.6; } break;
                }
                if (bondFrac > 0 && off[BOND] && S.nb < 64) {
                    int mat = 65 + (int)(W->rr[t][0] * 15), planned = 0;
                    for (int k = 0; k < kids; k++) { int ey = 34 + 2 * k + 18; if (ey > age) { mat = ey; planned = 1; break; } }
                    double amt = sur * bondFrac; S.bonds[S.nb] = (Bond){amt * (1 - g_spread / 2), 1, mat, planned}; S.nb++; S.cash -= amt; sur -= amt; }
                for (int k = 0; k < 3 && sur > 0; k++) { int c = pref[k]; if (c < 0 || !off[c]) continue;
                    if ((rel & 16) && t > 0 && W->crash[t - 1]) S.bonus[c] += R_hunt * sur / fmax(S.V[c] + sur, 1);
                    buy(&S, c, sur); sur = 0; }
                if (b == 7) { double l = (collLimit(&S) - S.sec) * P_lev; int c = off[GRO] ? GRO : (off[IDX] ? IDX : -1);
                    if (l > 0 && c >= 0) { S.sec += l; S.cash += l; buy(&S, c, l); } }
            }
            if (b == 9 && age >= 55 && age < 65 && off[BOND] && S.nb < 64) { double mv = S.V[IDX] * 0.2; if (mv > 0) { double got = sell(&S, IDX, mv);
                S.bonds[S.nb] = (Bond){got * (1 - g_spread / 2), 1, 66 + (int)(W->rr[t][1] * 14), 0}; S.nb++; S.cash -= got; } }
        }
        // ===== 決算 =====
        double yIn = FLOW_IN();
        S.cash += inc + yIn - out;
        S.cash += fmax(S.cash, 0) * EDEP[e];                       // 預金の利子
        if (S.dc > 0) S.dc *= 1 + CMU[IDX] + P_scale * f[0] + CVOL[IDX] * W->zdc[t];
        if (hasDC && age < P_dcAge && age < 65) S.dc += P_dc * salNow;
        if (mortPay > 0) { S.mortLeft--; S.mort = fmax(0, S.mort * (1 + P_mortRate) - mortPay); }
        // MTM（見えない）
        int ind = 0; if (rel & 2) { double tot = 0; for (int c = 0; c < NC; c++) tot += S.V[c]; ind = tot > 0 && (S.V[IDX] + S.V[GRO]) >= 0.5 * tot; }
        for (int c = 0; c < NC; c++) { if (S.V[c] <= 0) continue;
            double x0 = CX[c][0] + ((ind && (c == IDX || c == GRO)) ? 1 : 0);
            double r = CMU[c] + P_scale * (x0 * f[0] + CX[c][1] * f[1] + CX[c][2] * f[2] + CX[c][3] * f[3]) + CVOL[c] * W->z[t][c] + (W->crash[t] ? CCRASH[c] : 0) + S.bonus[c];
            if ((rel & 1) && r > 0) r *= 1 + R_comp * fmin(S.held[c], 30);
            if ((rel & 64) && f[3] >= 2 && (c == INFB || c == GOLD) && r > 0) r *= 2;
            if (r < -0.9) r = -0.9;
            S.V[c] *= 1 + r; S.held[c]++; S.bonus[c] = 0; }
        for (int k = 0; k < S.nb; k++) { if (age >= S.bonds[k].mat) { S.bonds[k] = S.bonds[--S.nb]; k--; continue; } S.bonds[k].m *= 1 + P_scale * (-f[1] - f[3]); }
        // 持ち家の value は買った値段のまま（死ぬまでロック）
        if (S.cash < 0) { R.dead_age = age; return R; }
        R.dead_by_mtm = 0;
        // 来年の flow を決める
        if (age < 64) {
            if (W->defU[t] < JDEF[W->job]) { sal *= 0.7; memcpy(jx, JX[0], sizeof jx); }
            if (age < 50) { sal *= 1 + P_sg; salSp *= 1 + P_sg; }
            salNow = sal * (1 + P_scale * dot(jx, f));
        }
        double infl = P_pi0 + P_piF * f[3]; price *= 1 + infl; L *= 1 + infl;   // インフレ ×1 ＝ 生活費の上がり
    }
    // 80 歳で売れる資産を全部売る。持ち家は買った値段で入る
    double w = S.cash + bondVal(&S) + S.houseV + S.dc - S.sec - S.card - S.mort; for (int c = 0; c < NC; c++) w += S.V[c];
    R.final_w = w; return R;
}

static int cmpd(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return (x > y) - (x < y); }
static void setp(const char *k, const char *v) {
    double x = atof(v);
#define P(name, var) else if (!strcmp(k, name)) var = x;
    if (!strcmp(k, "runs")) P_runs = (int)x; else if (!strcmp(k, "seed")) P_seed = (unsigned long long)x;
    P("scale", P_scale) P("spread", P_spread) P("L0", P_L0) P("pi0", P_pi0) P("piF", P_piF) P("sg", P_sg) P("jsScale", P_jsScale) P("cash0", P_cash0)
    P("spouse", P_spouse) P("wedding", P_wedding) P("kidL", P_kidL) P("edu", P_edu) P("house", P_house) P("down", P_down)
    P("care", P_care) P("careL", P_careL) P("medP", P_medP) P("medL", P_medL) P("carP", P_carP) P("carL", P_carL)
    P("pension", P_pension) P("pensionSp", P_pensionSp) P("crash0", P_crash0) P("crashBoom", P_crashBoom) P("eraP", P_eraP)
    P("scholar", P_scholar) P("lev", P_lev) P("offer", P_offer) P("rndBuy", P_rndBuy) P("rndLoan", P_rndLoan)
    P("muIDX", CMU[IDX]) P("muGRO", CMU[GRO]) P("muHDV", CMU[HDV]) P("muREIT", CMU[REIT]) P("muGOLD", CMU[GOLD]) P("muINFB", CMU[INFB])
    P("volIDX", CVOL[IDX]) P("volGRO", CVOL[GRO]) P("volHDV", CVOL[HDV]) P("yHDV", CYLD[HDV]) P("crashGRO", CCRASH[GRO])
    P("inf23", P_inf23) P("rentSave", P_rentSave) P("kidY", P_kidY) P("dc", P_dc) P("lockP", P_lockP) P("relicAge1", P_relicAge1) P("Rcomp", R_comp) P("Rplan", R_plan) P("Rhunt", R_hunt) P("RindepFrac", R_indepFrac) P("RindepCut", R_indepCut) P("relicAge2", P_relicAge2)
    else { fprintf(stderr, "unknown %s\n", k); exit(1); }
#undef P
}

int main(int argc, char **argv) {
    for (int i = 1; i < argc; i++) { char *e = strchr(argv[i], '='); if (!e) continue; *e = 0; setp(argv[i], e + 1); }
    set_regimes(); rs = P_seed * 2654435761ULL + 88172645463325252ULL;
    static double fw[NB][2][100000], da[NB][100000]; int nfw[NB][2] = {{0}}, nda[NB] = {0};
    double surv[NB][2] = {{0}}, mtm[NB] = {0}, win[NB] = {0}; int dec[NB][6] = {{0}};
    double eraS[NE][NB] = {{0}}, eraN[NE] = {0};
    World *W = malloc(sizeof(World));
    static double kh[3][2][100000]; int nkh[3][2] = {{0}}; double khS[3][2] = {{0}}, khN[3][2] = {{0}}, kidNetS = 0, kidNetN = 0;
    for (int r = 0; r < P_runs; r++) {
        make_world(W); double best = -1e18; int bi = -1;
        for (int b = 0; b < NB; b++) for (int ro = 0; ro < 2; ro++) { if (b == 5) continue;
            if (b <= 1 && ro == 1) { surv[b][1] = surv[b][0]; continue; }
            Result R = run(W, b, ro);
            if (b == 2 && ro == 1) { khN[R.kids][R.house]++; if (R.dead_age == 0) { khS[R.kids][R.house]++; kh[R.kids][R.house][nkh[R.kids][R.house]++] = R.final_w; if (R.kids) { kidNetS += R.kidNet / R.kids; kidNetN++; } } }
            if (R.dead_age == 0) { surv[b][ro]++; fw[b][ro][nfw[b][ro]++] = R.final_w;
                if (ro == 1 && R.final_w > best) { best = R.final_w; bi = b; }
                if (ro == 1) eraS[W->eras[3]][b]++; }
            else if (ro == 0) { da[b][nda[b]++] = R.dead_age; dec[b][(R.dead_age - 20) / 10]++; if (R.dead_by_mtm) mtm[b]++; }
        }
        eraN[W->eras[3]]++;
        if (bi >= 0) win[bi]++;
    }
    printf("build,surv_no_relic,surv_relic,median_wealth_relic,win_share,median_bankrupt_age,dead_20s,dead_30s,dead_40s,dead_50s,dead_60s,dead_70s,dead_unpayable_share\n");
    for (int b = 0; b < NB; b++) { if (b == 5) continue;
        qsort(fw[b][1], nfw[b][1], sizeof(double), cmpd); qsort(fw[b][0], nfw[b][0], sizeof(double), cmpd); qsort(da[b], nda[b], sizeof(double), cmpd);
        double sr = (b <= 1) ? surv[b][0] : surv[b][1];
        printf("%s,%.3f,%.3f,%.0f,%.3f,%.0f", BN[b], surv[b][0] / P_runs, sr / P_runs, nfw[b][1] ? fw[b][1][nfw[b][1] / 2] : (nfw[b][0] ? fw[b][0][nfw[b][0] / 2] : 0), win[b] / P_runs, nda[b] ? da[b][nda[b] / 2] : 0);
        for (int d = 0; d < 6; d++) { printf(",%.3f", (double)dec[b][d] / P_runs); }
        printf(",%.2f\n", nda[b] ? mtm[b] / nda[b] : 0);
    }
    printf("era4_survival(relic)");
    for (int e = 0; e < NE; e++) { printf(",%s", EN[e]); for (int b = 2; b < NB; b++) if (b != 5) printf(":%.0f", 100 * eraS[e][b] / fmax(eraN[e], 1)); }
    printf("\n");
    printf("index_build_by_kids_house(kids,house,share,survival,median_score)\n");
    for (int k = 0; k < 3; k++) for (int h = 0; h < 2; h++) { qsort(kh[k][h], nkh[k][h], sizeof(double), cmpd);
        printf("%d,%d,%.3f,%.3f,%.0f\n", k, h, khN[k][h] / P_runs, khS[k][h] / fmax(khN[k][h], 1), nkh[k][h] ? kh[k][h][nkh[k][h] / 2] : 0); }
    printf("kid_net_per_child_to80(nominal),%.0f\n", kidNetS / fmax(kidNetN, 1));
    return 0;
}
