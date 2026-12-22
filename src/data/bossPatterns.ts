import { EnemyArchetype, StageId } from '../types/game';

export interface BossPatternSpec {
  name: string;
  telegraph: string;
  area: string;
  damageFormula: string;
  cooldown: string;
  desc: string;
}

export interface BossCompendiumEntry {
  stageId: StageId;
  type: EnemyArchetype;
  name: string;
  title: string;
  accentColor: string;
  patterns: [BossPatternSpec, BossPatternSpec, BossPatternSpec];
}

export const BOSS_COMPENDIUM: BossCompendiumEntry[] = [
  {
    stageId: 1,
    type: 'boss1',
    name: '폭풍의 멧돼지 기수',
    title: '스테이지 1 · 왕국 외곽 초원 보스',
    accentColor: '#dc2626',
    patterns: [
      {
        name: '붉은 직선 돌진 & 먼지 충격파',
        telegraph: '0.65초 붉은 직선 경고선',
        area: '폭 62px · 길이 380px 돌진 경로',
        damageFormula: '기본 DMG × 1.15',
        cooldown: '약 2.4초 순환',
        desc: '거대 멧돼지를 몰아 맹돌진하고 착지 시 먼지 충격파를 일으킵니다.',
      },
      {
        name: '3방향 투창 일제 사격',
        telegraph: '무기 거양 모션 0.5초',
        area: '전방 3갈래 (악몽 5갈래)',
        damageFormula: '기본 DMG × 0.90',
        cooldown: '약 2.4초 순환',
        desc: '고속 창날 투창을 부채꼴로 연사합니다.',
      },
      {
        name: '사냥개 3기 소환',
        telegraph: '붉은 오라 집결',
        area: '보스 반경 95px 3지점',
        damageFormula: '사냥개 HP 58 / DMG 14 / SPD 158',
        cooldown: '약 2.4초 순환',
        desc: '빠른 추적 속도를 지닌 사냥개 3마리를 소환합니다.',
      },
    ],
  },
  {
    stageId: 2,
    type: 'bossSwamp',
    name: '맹독 포자 군주',
    title: '스테이지 2 · 속삭이는 버섯 늪지 보스',
    accentColor: '#4ade80',
    patterns: [
      {
        name: '맹독 포자 폭격',
        telegraph: '0.7초 붉은 원 3개 예고',
        area: '반경 85px × 3개 + 3초 독 장판',
        damageFormula: '폭발 24 DMG + 8 DMG/0.5s',
        cooldown: '4.5초',
        desc: '하늘로 포자를 쏘아 올려 3곳을 폭발시키고 3초간 독 웅덩이를 남깁니다.',
      },
      {
        name: '늪지 덩굴 속박',
        telegraph: '0.6초 직선 경고선',
        area: '280px × 36px 덩굴 줄기',
        damageFormula: '22 DMG + 1.0초 속박',
        cooldown: '6.0초',
        desc: '플레이어 방향으로 가시 덩굴이 솟아올라 피해와 속박을 입힙니다.',
      },
      {
        name: '자폭 미니버섯 분출',
        telegraph: '포자 팽창 모션',
        area: '주변 4방위 소환',
        damageFormula: 'HP 35 / DMG 10 / SPD 165',
        cooldown: '8.0초',
        desc: '빠르게 달려들어 접촉 폭발하는 미니버섯 4기를 소환합니다.',
      },
    ],
  },
  {
    stageId: 3,
    type: 'boss2',
    name: '고대 거석 골렘',
    title: '스테이지 3 · 고대 석조 유적 보스',
    accentColor: '#22d3ee',
    patterns: [
      {
        name: '지진 강타 (360° 바위 고리)',
        telegraph: '0.70초 원형 경고장판',
        area: '반경 135px (악몽 165px)',
        damageFormula: '기본 DMG × 1.15',
        cooldown: '약 2.6초 순환',
        desc: '주변 전체에 360도 암석 충격파 고리를 퍼뜨립니다.',
      },
      {
        name: '낙석 투하 (지면 그림자 예고)',
        telegraph: '0.72초 원형 그림자 예고',
        area: '반경 56px × 5개 (악몽 7개)',
        damageFormula: '기본 DMG × 0.95',
        cooldown: '약 2.6초 순환',
        desc: '플레이어 위치와 주변에 거대한 낙석을 떨어뜨립니다.',
      },
      {
        name: '룬 석갑 방어막 (4초 반사)',
        telegraph: '즉시 청록 팔각 결계 전개',
        area: '보스 본체 보호막 (4.0초)',
        damageFormula: '플레이어 투사체 반사',
        cooldown: '약 2.6초 순환',
        desc: '4초 동안 날아오는 플레이어 투사체를 역으로 반사합니다.',
      },
    ],
  },
  {
    stageId: 4,
    type: 'bossForge',
    name: '용광로 대장장이 볼칸',
    title: '스테이지 4 · 작열하는 용암 대장간 보스',
    accentColor: '#fb923c',
    patterns: [
      {
        name: '모루 망치 강타',
        telegraph: '0.65초 원형 예고장판',
        area: '반경 140px + 8방향 화염 파편',
        damageFormula: '강타 36 DMG + 파편 22 DMG',
        cooldown: '4.2초',
        desc: '보스 주변을 강타한 뒤 8방향으로 용암 불꽃 파편을 흩뿌립니다.',
      },
      {
        name: '용암 부채꼴 일제사격',
        telegraph: '0.5초 붉은 부채꼴 예고',
        area: '60° 각도 5발 (290px/s)',
        damageFormula: '각 28 DMG',
        cooldown: '5.0초',
        desc: '전방 부채꼴 범위로 작열하는 용암 구체 5발을 발사합니다.',
      },
      {
        name: '연쇄 용암 기둥 분출',
        telegraph: '0.65초 순차 원형 4개 예고',
        area: '반경 65px × 4개',
        damageFormula: '기둥당 32 DMG',
        cooldown: '7.5초',
        desc: '플레이어 이동 경로를 따라 4개의 용암 기둥을 연속 분출시킵니다.',
      },
    ],
  },
  {
    stageId: 5,
    type: 'boss3',
    name: '심연의 사령관 리치',
    title: '스테이지 5 · 저주받은 묘지 보스',
    accentColor: '#c084fc',
    patterns: [
      {
        name: '나선형 저주 해골 탄막',
        telegraph: '0.5초 경고음 + 마법진',
        area: '전방위 8발 (악몽 12발)',
        damageFormula: '기본 DMG × 0.80',
        cooldown: '약 2.3초 순환',
        desc: '사방으로 회전하는 저주 해골 투사체를 일제히 방출합니다.',
      },
      {
        name: '망자의 뼈 손아귀 솟구침',
        telegraph: '0.65초 보라 원형 예고',
        area: '반경 52px × 3개 (악몽 5개)',
        damageFormula: '기본 DMG × 0.95',
        cooldown: '약 2.3초 순환',
        desc: '지면에서 거대한 뼈 손아귀가 솟구쳐 올라 공격합니다.',
      },
      {
        name: '해골 근위병 4기 소환',
        telegraph: '보라색 소환 섬광',
        area: '주변 4방위 95px 지점',
        damageFormula: '해골 전사 HP 112 / DMG 20',
        cooldown: '약 2.3초 순환',
        desc: '해골 전사 4기를 동시 부활시켜 포위망을 형성합니다.',
      },
    ],
  },
  {
    stageId: 6,
    type: 'bossFrost',
    name: '만년설의 빙결 여왕',
    title: '스테이지 6 · 얼어붙은 서리 협곡 보스',
    accentColor: '#67e8f9',
    patterns: [
      {
        name: '8방향 얼음창 노바 (2연발)',
        telegraph: '0.5초 별빛 예고',
        area: '8발 × 2회 (22.5° 교차, 330px/s)',
        damageFormula: '각 42 DMG',
        cooldown: '4.0초',
        desc: '관통형 얼음창 8발을 22.5도 어긋나게 2연속 방출합니다.',
      },
      {
        name: '빙하 서리 팽창 고리',
        telegraph: '0.7초 빙결 고리 예고 (80→200px)',
        area: '반경 200px 얼음 충격파',
        damageFormula: '45 DMG + 1.0초 빙결 기절',
        cooldown: '5.5초',
        desc: '거대한 빙하 고리를 확장시켜 범위 내 적을 1초간 동결시킵니다.',
      },
      {
        name: '서리 회오리 3기 소환',
        telegraph: '한기 소용돌이 집결',
        area: '5초 지속 배회 회오리 3기 (130px/s)',
        damageFormula: '30 DMG / 0.5s',
        cooldown: '7.5초',
        desc: '전장을 5초 동안 배회하는 서리 토네이도 3개를 소환합니다.',
      },
    ],
  },
  {
    stageId: 7,
    type: 'boss4',
    name: '태양의 심판관 세라핌',
    title: '스테이지 7 · 황금 왕성 최상층 보스',
    accentColor: '#fde047',
    patterns: [
      {
        name: '회전 태양 십자 레이저 (+ / X)',
        telegraph: '0.65초 황금빛 십자 조준선',
        area: '폭 32px · 사거리 420px × 2줄기',
        damageFormula: '기본 DMG × 1.10',
        cooldown: '약 2.0초 순환',
        desc: '+자와 X자를 번갈아 가며 태양 심판 광선을 발사합니다.',
      },
      {
        name: '빛의 창 비',
        telegraph: '0.60초 황금 원형 예고',
        area: '반경 48px × 5개 (악몽 8개)',
        damageFormula: '기본 DMG × 0.95',
        cooldown: '약 2.0초 순환',
        desc: '하늘에서 빛의 창을 연속 투하합니다.',
      },
      {
        name: '이중 광휘 충격파 (Double Nova)',
        telegraph: '0.55초 / 1.05초 2연속 고리',
        area: '1차 145px · 2차 230px',
        damageFormula: '각 파동 기본 DMG × 1.00',
        cooldown: '약 2.0초 순환',
        desc: '내·외부로 연속 팽창하는 황금 충격파 고리를 방출합니다.',
      },
    ],
  },
  {
    stageId: 8,
    type: 'bossVoid',
    name: '공허의 왕관 아자젤',
    title: '스테이지 8 · 심연의 차원 균열 보스',
    accentColor: '#f43f5e',
    patterns: [
      {
        name: '차원 균열 참격 (3교차)',
        telegraph: '0.6초 진홍빛 교차선 3개',
        area: '420px × 32px × 3줄기',
        damageFormula: '즉발 68 DMG',
        cooldown: '3.8초',
        desc: '플레이어를 중심으로 3갈래 차원 참격선을 그어 일제 폭발시킵니다.',
      },
      {
        name: '특이점 블랙홀 + 나선 탄막',
        telegraph: '150px 공허 와류 개방 (2.5초)',
        area: '흡인 150px + 공허 구체 12발 (310px/s)',
        damageFormula: '구체당 52 DMG',
        cooldown: '5.8초',
        desc: '2.5초간 플레이어를 끌어당기며 12발의 공허 구체를 나선 방출합니다.',
      },
      {
        name: '그림자 분신 강습',
        telegraph: '보라빛 차원 잔상 2기 생성',
        area: '분신 2기 동시 돌진 (HP 600)',
        damageFormula: '분신 접촉 42 DMG',
        cooldown: '8.0초',
        desc: 'HP 600의 반투명 그림자 분신 2기를 소환해 보스와 함께 돌진시킵니다.',
      },
    ],
  },
  {
    stageId: 9,
    type: 'bossClock',
    name: '거대 시계장치 파수꾼 크로노스',
    title: '스테이지 9 · 태엽 기계탑 보스',
    accentColor: '#fde047',
    patterns: [
      {
        name: '시계바늘 쌍둥이 레이저 스윕',
        telegraph: '0.7초 황금 조준선',
        area: '180° 회전 쌍둥이 광선 (420px)',
        damageFormula: '82 DMG',
        cooldown: '4.5초',
        desc: '시침과 분침 모양의 쌍둥이 레이저가 180도로 회전하며 전장을 쓸어버립니다.',
      },
      {
        name: '8방향 톱니바퀴 버스트',
        telegraph: '0.45초 태엽 가열',
        area: '전방위 8발 (320px/s · 벽 1회 반사)',
        damageFormula: '각 68 DMG',
        cooldown: '5.0초',
        desc: '벽에 한 번 반사되는 날카로운 톱니 투사체 8개를 사방으로 발사합니다.',
      },
      {
        name: '증기 과부하 돌진',
        telegraph: '0.6초 붉은 직선 경고',
        area: '돌진 경로 + 증기 배출구 3개',
        damageFormula: '증기 55 DMG / 0.5s',
        cooldown: '7.0초',
        desc: '고압 증기를 뿜으며 돌진하고 지나간 자리에 3개의 증기 함정을 남깁니다.',
      },
    ],
  },
  {
    stageId: 10,
    type: 'bossAbyss',
    name: '심해의 군주 레비아탄',
    title: '스테이지 10 · 심해의 가라앉은 신전 보스',
    accentColor: '#5eead4',
    patterns: [
      {
        name: '해일 쓸기 (Tidal Wave)',
        telegraph: '0.7초 500×110px 청록 경고선',
        area: '폭 110px · 길이 500px 파도',
        damageFormula: '98 DMG + 강한 넉백',
        cooldown: '4.8초',
        desc: '거대한 심해 해일을 일으켜 경로상의 상대를 강하게 밀쳐냅니다.',
      },
      {
        name: '심해 소용돌이 (Whirlpool)',
        telegraph: '2.2초 170px 흡인 와류',
        area: '반경 170px 흡인 후 폭발',
        damageFormula: '폭발 90 DMG',
        cooldown: '6.0초',
        desc: '2.2초 동안 중심부로 끌어당긴 뒤 수압 폭발을 일으킵니다.',
      },
      {
        name: '심해 낙뢰 폭격',
        telegraph: '0.6초 순차 70px 원형 5개',
        area: '반경 70px × 5연속',
        damageFormula: '각 85 DMG',
        cooldown: '5.2초',
        desc: '플레이어 주변에 5번 연속으로 푸른 심해 번개를 떨어뜨립니다.',
      },
    ],
  },
  {
    stageId: 11,
    type: 'bossBlood',
    name: '진홍빛 밤의 여왕 카밀라',
    title: '스테이지 11 · 혈월의 마왕성 외곽 보스',
    accentColor: '#fda4af',
    patterns: [
      {
        name: '진홍 박쥐 회오리 돌진',
        telegraph: '0.5초 붉은 직선 3회 예고',
        area: '연속 3회 고속 돌진',
        damageFormula: '각 115 DMG',
        cooldown: '4.4초',
        desc: '박쥐 떼로 변해 붉은 궤적을 따라 3회 연속 쇄도합니다.',
      },
      {
        name: '십자(+ / X) 핏빛 창 폭격',
        telegraph: '0.6초 +/X 광선 예고',
        area: '440px × 32px 십자 광선',
        damageFormula: '120 DMG',
        cooldown: '5.5초',
        desc: '+자와 X자 핏빛 창 광선을 교차 발사합니다.',
      },
      {
        name: '혈월 결속 수정 (Sanguine Tether)',
        telegraph: '주변 4개 수정 소환',
        area: '파괴 전까지 초당 40 HP 흡수',
        damageFormula: '수정 파괴로 해제',
        cooldown: '7.5초',
        desc: '핏빛 수정 4개를 소환해 체력을 흡수합니다. 수정을 부숴야 해제됩니다.',
      },
    ],
  },
  {
    stageId: 12,
    type: 'bossAstra',
    name: '태초의 별빛 신 아스트라',
    title: '스테이지 12 · 창세의 별빛 성소 최종 보스',
    accentColor: '#fef08a',
    patterns: [
      {
        name: '별자리 궤도 광선 격자',
        telegraph: '0.7초 별 모양 예고선',
        area: '오각성 궤도 광선 격자',
        damageFormula: '155 DMG',
        cooldown: '4.5초',
        desc: '하늘의 별자리를 지상에 새겨 교차 궤도 광선을 일제 발사합니다.',
      },
      {
        name: '초신성 붕괴 (Supernova)',
        telegraph: '2.0초 전역 경고 (안전 원 1곳)',
        area: '110px 안전 지대 외 전 구역',
        damageFormula: '외부 240 DMG',
        cooldown: '8.5초',
        desc: '단 하나의 110px 안전 원 외의 모든 공간을 초신성 폭발로 뒤덮습니다.',
      },
      {
        name: '삼원소 별빛 화신 소환',
        telegraph: '황금빛 분열 섬광',
        area: '화신 3기 동시 소환 (HP 1,500)',
        damageFormula: '화신 접촉/탄막 78 DMG',
        cooldown: '9.0초',
        desc: 'HP 1,500의 별빛 화신 3기를 소환해 동시 별빛 일제 사격을 가합니다.',
      },
    ],
  },
];

export interface SpecialMobEntry {
  type: EnemyArchetype;
  name: string;
  badge: string;
  hp: string;
  dmg: string;
  speed: string;
  desc: string;
  accentColor: string;
}

export const SPECIAL_MOBS_COMPENDIUM: SpecialMobEntry[] = [
  {
    type: 'fallenKnightSpirit',
    name: '죽은 기사의 원혼',
    badge: '05:00+ 무한 스케일링',
    hp: '115 (06:00+ 분당 ×1.45)',
    dmg: '22 (06:00+ 분당 ×1.30)',
    speed: '165px/s (분당 +12, 최대 320)',
    desc: '05:00부터 0.45초마다 14기 출현하며 1분마다 무한 강화됩니다. 06:00 이후 골드 드롭 0%!',
    accentColor: '#38bdf8',
  },
  {
    type: 'hound',
    name: '사냥개',
    badge: '1스테이지 보스 소환',
    hp: '58',
    dmg: '14',
    speed: '158px/s',
    desc: '폭풍의 멧돼지 기수가 3기씩 소환하는 고속 추적 몬스터입니다.',
    accentColor: '#f59e0b',
  },
  {
    type: 'miniShroom',
    name: '자폭 미니버섯',
    badge: '2스테이지 보스 소환',
    hp: '35',
    dmg: '10',
    speed: '165px/s',
    desc: '맹독 포자 군주가 4기씩 소환하며 접촉 시 독 포자와 함께 자폭합니다.',
    accentColor: '#4ade80',
  },
  {
    type: 'shadowClone',
    name: '아자젤의 그림자 분신',
    badge: '8스테이지 보스 소환',
    hp: '600',
    dmg: '42',
    speed: '145px/s',
    desc: '공허의 왕관 아자젤이 2기씩 소환하는 반투명 그림자 분신입니다.',
    accentColor: '#f43f5e',
  },
  {
    type: 'bloodCrystal',
    name: '핏빛 결속 수정',
    badge: '11스테이지 보스 소환',
    hp: '900',
    dmg: '흡혈 40/s',
    speed: '고정',
    desc: '진홍빛 밤의 여왕 카밀라가 소환하는 수정으로 파괴 전까지 보스 HP를 회복시킵니다.',
    accentColor: '#fb7185',
  },
  {
    type: 'astralAvatar',
    name: '별빛 화신',
    badge: '12스테이지 보스 소환',
    hp: '1,500',
    dmg: '78',
    speed: '120px/s',
    desc: '태초의 별빛 신 아스트라가 3기씩 소환하는 원거리 별빛 분신입니다.',
    accentColor: '#fde047',
  },
];
