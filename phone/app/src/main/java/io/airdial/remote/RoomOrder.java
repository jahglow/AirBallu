package io.airdial.remote;

import java.util.*;

/** One room order for the phone, both watch lists and portable copies. No second index to migrate. */
final class RoomOrder {
    static String key(Unit u){return u.roomKey;}
    static String normalize(String name){return name.trim().toLowerCase(Locale.ROOT);}
    static String ids(List<Unit> units){
        org.json.JSONArray result=new org.json.JSONArray();
        for(List<Unit> group:groups(units)){
            org.json.JSONArray ids=new org.json.JSONArray();
            for(Unit u:group)ids.put(u.id);
            result.put(ids);
        }
        return result.toString();
    }
    static List<List<Unit>> groups(List<Unit> units){
        Map<String,List<Unit>> byRoom=new LinkedHashMap<>();
        for(Unit u:units)byRoom.computeIfAbsent(key(u),k->new ArrayList<>()).add(u);
        return new ArrayList<>(byRoom.values());
    }
    private static List<Unit> flatten(List<List<Unit>> groups){
        List<Unit> result=new ArrayList<>();
        for(List<Unit> group:groups)result.addAll(group);
        return result;
    }
    static List<Unit> arrange(List<Unit> units){return flatten(groups(units));}
    static List<Unit> move(List<Unit> units,String from,String to){
        List<List<Unit>> groups=groups(units);
        int src=-1,dst=-1;
        for(int i=0;i<groups.size();i++)for(Unit u:groups.get(i)){
            if(u.id.equals(from))src=i;
            if(u.id.equals(to))dst=i;
        }
        if(src<0||dst<0||src==dst)return units;
        groups.add(dst,groups.remove(src));
        return flatten(groups);
    }
}
