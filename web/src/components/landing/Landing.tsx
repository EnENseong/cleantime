import { getLandingGuide } from '@/lib/catalog/landing-guide';
import { LandingExperience } from './LandingExperience';

/**
 * 비회원 첫 화면 U00(/). 회원은 proxy가 내 일정으로 보낸다.
 * 팩 정보는 서버가 한 번 만들어 넘기고, 주소의 선택(?areas=)은 화면에서 읽는다(11-2D-2: 승인 시안 V3.2 통합).
 */
export async function Landing() {
  return <LandingExperience guide={await getLandingGuide()} />;
}
