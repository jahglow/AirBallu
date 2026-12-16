package io.airdial.remote;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;

/** Only the installer receives a temporary read grant for one verified update. */
public final class ApkProvider extends ContentProvider {
    static final String MIME="application/vnd.android.package-archive";
    static Uri uri(File apk){
        return new Uri.Builder().scheme("content").authority(BuildConfig.APPLICATION_ID+".updates")
            .appendPath(apk.getName()).build();
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return MIME;}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        String name=uri.getLastPathSegment();
        if(!"r".equals(mode)||name==null||!name.matches("AirBallu-[0-9]+\\.apk"))
            throw new FileNotFoundException();
        File file=new File(getContext().getCacheDir(),name);
        if(!uri.equals(uri(file)))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file,ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u,String[] p,String w,String[] a,String o){return null;}
    @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String where,String[] args){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues v,String w,String[] a){throw new UnsupportedOperationException();}
}
