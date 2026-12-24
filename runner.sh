# will NOT restart when the exit code is 0

until npm run main fromSh; do
    exit_code=$?
    if [ "$exit_code" -eq 69 ]; then
        echo "Bot process will be redeployed."
        git pull origin master
        tsc
    else
        echo "Bot process has died ... will restart it now."
        sleep 60
    fi
done
