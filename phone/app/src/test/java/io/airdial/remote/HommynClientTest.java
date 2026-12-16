package io.airdial.remote;

import java.util.*;
import org.json.*;
import org.junit.*;
import static org.junit.Assert.*;
import static io.airdial.remote.HommynClient.*;

public class HommynClientTest {
    private static class Fake implements Transport{
        final List<Step> steps=new ArrayList<>();
        final Deque<Reply> results=new ArrayDeque<>();
        JSONObject body;
        String header;
        @Override public Reply send(Step step,JSONObject body,String bearer){
            steps.add(step);this.body=body;header=bearer;
            assertEquals(step!=Step.START&&step!=Step.VERIFY,bearer!=null);
            return results.removeFirst();
        }
        void ok(String body){results.add(new Reply(200,body));}
    }
    private final Fake fake=new Fake();
    private final HommynClient api=new HommynClient(fake,client("16","realme","test",Arrays.asList("ru_RU")));
    @Test public void passwordUsesAirBalluIdentityAndTokenOnlyForList()throws Exception{
        fake.ok("{\"challenge\":\"PASSWORD_VERIFIER\",\"session\":\"s1\"}");
        fake.ok("{\"access_token\":\"user.a-b_c\"}");
        fake.ok("{}");
        Auth auth=api.start(" me@example.com ");
        assertEquals("me@example.com",fake.body.getString("email"));
        assertFalse(fake.body.has("phone"));
        assertEquals(2,fake.body.length());
        JSONObject metadata=fake.body.getJSONObject("client");
        assertEquals(BuildConfig.APPLICATION_ID,metadata.getString("bundle"));
        assertEquals("AirBallu",metadata.getJSONObject("deviceInfo").getString("name"));
        assertEquals("ru_RU",metadata.getJSONArray("locales").getString(0));
        Auth reply=api.confirm(auth,"  fake  ");
        assertEquals(3,fake.body.length());
        assertEquals("PASSWORD_VERIFIER",fake.body.getString("challenge"));
        assertEquals("s1",fake.body.getString("session"));
        assertEquals("  fake  ",fake.body.getString("response"));
        assertTrue(api.list(reply.token,Collections.emptyList()).isEmpty());
        assertEquals("user.a-b_c",fake.header);assertNull(fake.body);
        assertEquals(Arrays.asList(Step.START,Step.VERIFY,Step.LIST),fake.steps);
    }
    @Test public void phoneAndServerChosenChallenges()throws Exception{
        fake.ok("{\"session\":\"A\",\"challenge\":\"SMS_CODE\"}");
        fake.ok("{\"session\":\"B\",\"challenge\":\"EMAIL_CODE\"}");
        fake.ok("{\"access_token\":\"ok\"}");
        Auth init=api.start("+7 (000) 000-00-00");
        assertEquals("+70000000000",fake.body.getString("phone"));
        assertEquals("+79000000000",HommynClient.contact("900 000 00 00"));
        assertEquals("SMS_CODE",init.challenge);
        Auth next=api.confirm(init,"0012");
        assertEquals("0012",fake.body.getString("response"));
        assertEquals("EMAIL_CODE",next.challenge);
        assertEquals("ok",api.confirm(next,"0234").token);
        assertEquals("B",fake.body.getString("session"));
    }
    @Test public void fullSyncIncludesOtherModelsSkipsTombstonesAndKeepsLocalKeys()throws Exception{
        List<Unit> rooms=new ArrayList<>();
        JSONObject records=new JSONObject();
        for(int i=0;i<8;i++){
            int t=i<4?59:20;
            rooms.add(new Unit("0000000"+i,"Моя "+i,"00112233aa0"+i,new byte[16],t));
            records.put("00:11:22:33:AA:0"+i,new JSONObject().put("type",t).put("synced",12)
                .put("name","Ballu").put("token","never-display").put("vendor","rusclimate")
                .put("place",new JSONObject().put("location","Дом").put("room","Комната "+i)));
        }
        records.put("other",new JSONObject().put("type",153).put("name","New"));
        records.put("old",new JSONObject().put("deleted",true));
        fake.ok(records.toString());
        List<Device> cloud=api.list("bearer",Collections.unmodifiableList(rooms));
        assertEquals(9,cloud.size());assertEquals(8,cloud.stream().filter(d->d.matched).count());
        for(int i=0;i<8;i++){
            assertEquals("Моя "+i,rooms.get(i).name);
            assertArrayEquals(new byte[16],rooms.get(i).token);
            assertEquals("Комната "+i,cloud.get(i+1).room);
            assertEquals("Дом",cloud.get(i+1).location);
        }
        assertFalse(cloud.get(0).matched);
    }
    @Test public void malformedAndExpiredCannotLookLikeAnEmptyHome()throws Exception{
        for(String body:new String[]{"[]","<html>","{\"bad\":true}","{\"entry\":{\"invalid\":42}}"}){
            fake.ok(body);
            assertThrows(Problem.class,()->api.list("ok",Collections.emptyList()));
        }
        fake.results.add(new Reply(401,"raw-error"));
        Problem p=assertThrows(Problem.class,()->api.list("token-test",Collections.emptyList()));
        assertTrue(p.expired());assertFalse(p.report().contains("token-test"));assertFalse(p.report().contains("raw-error"));
    }
    @Test public void noRetriesOrLeaksOnError()throws Exception{
        fake.results.add(new Reply(429,"private-login@example.com"));
        Problem p=assertThrows(Problem.class,()->api.start("user@example.com"));
        assertTrue(p.report().contains("429"));assertFalse(p.report().contains("@"));
        assertThrows(Problem.class,()->api.start(" "));
        assertThrows(Problem.class,()->api.list("bad\nvalue",Collections.emptyList()));
        assertEquals(1,fake.steps.size());
        fake.ok("{\"session\":\"s\",\"challenge\":\"NEW_KIND\"}");
        assertEquals("CHALLENGE",assertThrows(Problem.class,()->api.start("user@example.com")).kind);
        fake.ok("{\"session\":\"s\",\"challenge\":\"PASSWORD_VERIFIER\"}");
        Auth init=api.start("user@example.com");
        fake.results.add(new Reply(400,"test-password"));
        Problem wrong=assertThrows(Problem.class,()->api.confirm(init,"test-password"));
        assertFalse(wrong.report().contains("test-password"));assertEquals(Step.VERIFY,wrong.step);
        assertEquals(4,fake.steps.size());
    }
    @Test public void profileShowsOnlyMaskedContactsAndLinkNeedsUserCode()throws Exception{
        fake.ok("{\"email\":\"alex@example.org\",\"identities\":{\"accounts.google.com\":\"test\"}}");
        Profile p=api.profile("account");
        assertEquals("a•••@example.org",p.email);assertEquals("",p.phone);assertTrue(p.google);
        assertEquals("account",fake.header);assertNull(fake.body);
        fake.ok("{\"session\":\"A\",\"challenge\":\"SMS_CODE\"}");
        Auth pending=api.link("8 (000) 000-00-00","account");
        assertEquals("+70000000000",fake.body.getString("phone"));assertEquals("account",fake.header);
        assertThrows(Problem.class,()->api.confirmLink(pending,"","account"));
        assertEquals(Arrays.asList(Step.PROFILE,Step.LINK),fake.steps);
        fake.results.add(new Reply(204,""));
        api.confirmLink(pending,"000223","account");
        assertEquals(Step.LINK_CONFIRM,fake.steps.get(2));assertEquals("account",fake.header);
        assertEquals("000223",fake.body.getString("response"));
        assertEquals("A",fake.body.getString("session"));assertFalse(fake.body.has("phone"));
    }
    @Test public void linkNeverAcceptsWrongChallengeOrMissingUser()throws Exception{
        assertThrows(Problem.class,()->api.profile(""));
        assertThrows(Problem.class,()->api.link("user@example.com",null));
        assertTrue(fake.steps.isEmpty());
        fake.ok("{\"session\":\"x\",\"challenge\":\"SMS_CODE\"}");
        assertThrows(Problem.class,()->api.link("user@example.com","account"));
        fake.ok("{\"session\":\"x\",\"challenge\":\"PASSWORD_VERIFIER\"}");
        assertThrows(Problem.class,()->api.link("user@example.com","account"));
        fake.ok("{\"session\":\"x\",\"challenge\":\"EMAIL_CODE\"}");
        Auth pending=api.link("user@example.com","account");
        fake.results.add(new Reply(400,"user@example.com"));
        Problem p=assertThrows(Problem.class,()->api.confirmLink(pending,"123","account"));
        assertFalse(p.report().contains("@"));assertEquals(Step.LINK_CONFIRM,p.step);
    }
    @Test public void transportErrorsDoNotEscapeOrRedirect()throws Exception{
        HommynClient tls=new HommynClient((s,b,h)->{throw new javax.net.ssl.SSLException("private");},new JSONObject());
        Problem p=assertThrows(Problem.class,()->tls.start("user@example.com"));
        assertEquals("TLS",p.kind);assertFalse(p.report().contains("private"));
        fake.results.add(new Reply(307,"https://invalid.example"));
        assertThrows(Problem.class,()->api.start("user@example.com"));
        assertEquals(1,fake.steps.size());
        for(Step s:Step.values())assertTrue(s.url.startsWith("https://"));
    }
}
