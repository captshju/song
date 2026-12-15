export interface StarterPreset {
  id: string;
  label: string;
  hint: string;
  words: string[];
}

export const STARTER_PRESETS: StarterPreset[] = [
  {
    id: 'night-bookstore',
    label: '심야 동네 서점 실험',
    hint: '공간·경험 아이디어를 구체화할 때',
    words: [
      '동네 서점',
      '새벽 2시',
      '무인 출입',
      '조용한 라디오',
      '밑줄 친 문장',
      '익명의 메모',
      '불면증',
      '따뜻한 차',
    ],
  },
  {
    id: 'lunch-micro-walk',
    label: '점심시간 15분 전환 앱',
    hint: '일상 습관·서비스 아이디어를 정리할 때',
    words: [
      '직장인',
      '점심시간',
      '15분 산책',
      '화면 피로',
      '랜덤 미션',
      '동네 골목',
      '혼자',
      '리셋',
    ],
  },
  {
    id: 'repair-archive',
    label: '낡은 물건 수리 기록',
    hint: '콘텐츠·커뮤니티 아이디어를 다듬을 때',
    words: [
      '고장난 물건',
      '버리기 아까움',
      '수리 과정',
      '장인의 손',
      '짧은 영상',
      '사연',
      '동네 철물점',
      '오래 쓰기',
    ],
  },
];

export const MAX_QUESTIONS = 20;
